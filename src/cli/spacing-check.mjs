import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { enginePath } from './engine.mjs';

/* global document, window, requestAnimationFrame */

const HELP = `usage: ewcms spacing-check --reference <url> [--build <url>] [--map <file>] [--json <file>] [--tolerance <px>] [--shots <dir>] [--full-page] [--jpeg-quality <1-100>] [--sections-only] [--header-widths <list>] [--root <dir>]

Compares a reference site with the build (http://localhost:4173 by default) without changing either.
Playwright must be available to the engine or installed in the site.

--reference <url>      required
--build <url>          default http://localhost:4173
--map <file>           JSON { "referenceSelectors": { "sections", "widgets", "footerSections", "items", "buttons" }, "hide": { "reference": [selectors], "build": [selectors] }, "pages": [{ "reference": "/…", "build": "/…", "sections": [{ "reference": 0, "build": 1, "widgets": [{ "reference": 0, "build": 1 }] }], "footer": [...] }] }
--json <file>          write the report as JSON
--tolerance <px>       default: one cell of the built section, minimum 1px
--shots <dir>          save paired section screenshots
--full-page            with --shots, also save full-page screenshots
--jpeg-quality <n>     pair JPEG quality 1-100 (default 70)
--sections-only        keep the section summary and section-level rows
--header-widths <list> comma-separated header widths in px (default 1440,1280,1024 with --shots)
--root <dir>           site folder (content/routes.json)

Exit 0: no differences or unmatched items. 1: differences or unmatched items. 2: any recorded failure, invalid input, or missing browser.`;

const PLAYWRIGHT_HELP =
  'Playwright is missing. Add Playwright to the site as a dev dependency (`bun add -d playwright`) and install Chromium (`bunx playwright install chromium`).';
const BROWSER_HELP =
  "Playwright's browser is missing. Add Playwright to the site as a dev dependency (`bun add -d playwright`) and install Chromium (`bunx playwright install chromium`).";

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 390, height: 844 },
];
const HEADER_WIDTHS = [1440, 1280, 1024];
const HEADER_HEIGHT = 900;

const SQS_BUTTONS = 'a.sqs-block-button-element, a.btn, button.btn, .list-item-content__button';
const BUILD_SELECTORS = {
  sections: '[data-router-view] > section.sec',
  footerSections: 'footer.site-footer section.sec',
  widgets: ':scope > .wgt',
  items: '[data-list-item]',
  buttons: '.btn, button',
};

function pageUrl(base, routePath) {
  const root = String(base).endsWith('/') ? String(base) : `${base}/`;
  return new URL(String(routePath).replace(/^\//, ''), root).href;
}

function staticRoutes(routes, { skip404 }) {
  const keys = Object.keys(routes?.routes ?? routes ?? {});
  const skipped = keys.filter((p) => p.includes('['));
  if (skip404 && keys.includes('/404/')) skipped.push('/404/');
  return {
    pages: keys.filter((p) => !p.includes('[') && !(skip404 && p === '/404/')),
    skipped,
  };
}

function parseSpacingCheckArgs(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      reference: { type: 'string' },
      build: { type: 'string' },
      map: { type: 'string' },
      json: { type: 'string' },
      tolerance: { type: 'string' },
      shots: { type: 'string' },
      'full-page': { type: 'boolean' },
      'jpeg-quality': { type: 'string' },
      'sections-only': { type: 'boolean' },
      'header-widths': { type: 'string' },
      root: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
    strict: true,
    allowPositionals: false,
  });
  return values;
}

function parseHeaderWidths(raw) {
  if (raw == null) return null;
  const parts = String(raw).split(',');
  if (!parts.length || parts.some((p) => p.trim() === ''))
    throw fail('invalid --header-widths: expected comma-separated positive integers');
  const widths = [];
  const seen = new Set();
  for (const part of parts) {
    const n = Number(part.trim());
    if (!Number.isInteger(n) || n <= 0)
      throw fail('invalid --header-widths: expected comma-separated positive integers');
    if (!seen.has(n)) {
      seen.add(n);
      widths.push(n);
    }
  }
  return widths;
}

function fail(message, code = 2) {
  const err = new Error(message);
  err.exitCode = code;
  return err;
}

function isIndex(n) {
  return Number.isInteger(n) && n >= 0;
}

export function readMapping(file) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    throw fail(`mapping file not found: ${file}`);
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw fail(`invalid mapping: ${file} is not JSON`);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw fail('invalid mapping: expected an object');
  if (data.referenceSelectors != null) {
    if (typeof data.referenceSelectors !== 'object' || Array.isArray(data.referenceSelectors))
      throw fail('invalid mapping: referenceSelectors must be an object');
    for (const key of Object.keys(data.referenceSelectors)) {
      if (!['sections', 'widgets', 'footerSections', 'items', 'buttons'].includes(key))
        throw fail(`invalid mapping: unknown referenceSelectors key "${key}"`);
      if (typeof data.referenceSelectors[key] !== 'string')
        throw fail(`invalid mapping: referenceSelectors.${key} must be a string`);
    }
  }
  if (data.pages != null) {
    if (!Array.isArray(data.pages)) throw fail('invalid mapping: pages must be an array');
    for (const [i, page] of data.pages.entries()) {
      if (!page || typeof page !== 'object') throw fail(`invalid mapping: pages[${i}]`);
      if (typeof page.reference !== 'string' || typeof page.build !== 'string')
        throw fail(`invalid mapping: pages[${i}] needs reference and build paths`);
      for (const kind of ['sections', 'footer']) {
        if (page[kind] == null) continue;
        if (!Array.isArray(page[kind]))
          throw fail(`invalid mapping: pages[${i}].${kind} must be an array`);
        for (const [j, pair] of page[kind].entries()) {
          if (!pair || !isIndex(pair.reference) || !isIndex(pair.build))
            throw fail(
              `invalid mapping: pages[${i}].${kind}[${j}] needs zero-based reference and build`,
            );
          if (pair.widgets == null) continue;
          if (!Array.isArray(pair.widgets))
            throw fail(`invalid mapping: pages[${i}].${kind}[${j}].widgets must be an array`);
          for (const [k, w] of pair.widgets.entries()) {
            if (!w || !isIndex(w.reference) || !isIndex(w.build))
              throw fail(
                `invalid mapping: pages[${i}].${kind}[${j}].widgets[${k}] needs zero-based reference and build`,
              );
          }
        }
      }
    }
  }
  if (data.hide != null) {
    if (typeof data.hide !== 'object' || Array.isArray(data.hide))
      throw fail('invalid mapping: hide must be an object');
    for (const key of Object.keys(data.hide)) {
      if (!['reference', 'build'].includes(key))
        throw fail(`invalid mapping: unknown hide key "${key}"`);
      if (!Array.isArray(data.hide[key]) || data.hide[key].some((s) => typeof s !== 'string'))
        throw fail(`invalid mapping: hide.${key} must be an array of strings`);
    }
  }
  return data;
}

export function measureDocument(doc, opts = {}) {
  const view = doc.defaultView;
  const styleOf = (el) => view.getComputedStyle(el);
  const hidden = (el) => {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      if (n.hidden) return true;
      const s = styleOf(n);
      if (s.display === 'none' || s.visibility === 'hidden') return true;
    }
    return false;
  };
  const boxOf = (el) => {
    const r = el.getBoundingClientRect();
    return {
      top: r.top,
      left: r.left,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    };
  };
  const pageBoxOf = (el) => {
    const r = el.getBoundingClientRect();
    const sx = view.scrollX || view.pageXOffset || 0;
    const sy = view.scrollY || view.pageYOffset || 0;
    return { x: r.left + sx, y: r.top + sy, width: r.width, height: r.height };
  };
  const sectionId = (el) => el.id || el.getAttribute('data-sec') || '';
  const visible = (el) => {
    if (hidden(el)) return false;
    const b = boxOf(el);
    return !(b.width === 0 && b.height === 0);
  };
  const cellOf = (section) => {
    const raw = styleOf(section).getPropertyValue('--cell').trim();
    const n = parseFloat(raw);
    return Number.isFinite(n) && n > 0 ? n : 1;
  };
  const buttonsIn = (root, selector) =>
    [...root.querySelectorAll(selector)]
      .filter(visible)
      .map((el) => ({ height: boxOf(el).height, box: boxOf(el) }));
  const itemsIn = (widget, selector) =>
    [...widget.querySelectorAll(selector)].filter(visible).map((el) => boxOf(el));
  const documentOrder = (a, b) => {
    if (a === b) return 0;
    const pos = a.compareDocumentPosition(b);
    if (pos & 4) return -1;
    if (pos & 2) return 1;
    return 0;
  };

  const override = opts.selectors || {};
  const kind = opts.kind || 'build';
  const buildSelectors = opts.buildSelectors || {
    sections: '[data-router-view] > section.sec',
    footerSections: 'footer.site-footer section.sec',
    widgets: ':scope > .wgt',
    items: '[data-list-item]',
    buttons: '.btn, button',
  };
  const sqsButtons =
    opts.sqsButtons || 'a.sqs-block-button-element, a.btn, button.btn, .list-item-content__button';
  let sectionsSel;
  let footerSel;
  let widgetsSel;
  let widgetsDirect = false;
  let itemsSel;
  let buttonsSel;
  let sqsWidgets = false;
  let itemsOverride = Boolean(override.items);

  if (kind === 'build') {
    sectionsSel = buildSelectors.sections;
    footerSel = buildSelectors.footerSections;
    widgetsSel = buildSelectors.widgets;
    widgetsDirect = true;
    itemsSel = buildSelectors.items;
    buttonsSel = buildSelectors.buttons;
  } else if (doc.querySelector('section.page-section')) {
    sectionsSel = 'main section.page-section';
    footerSel = 'footer section.page-section';
    itemsSel = '[data-list-item]';
    buttonsSel = sqsButtons;
    sqsWidgets = true;
  } else {
    sectionsSel = 'main > section';
    footerSel = 'footer > section';
    widgetsDirect = true;
    widgetsSel = ':scope > *';
    itemsSel = '[data-list-item]';
    buttonsSel = '.btn, button, a.btn';
  }
  if (override.sections) sectionsSel = override.sections;
  if (override.footerSections) footerSel = override.footerSections;
  if (override.widgets) {
    widgetsSel = override.widgets;
    widgetsDirect = false;
    sqsWidgets = false;
  }
  if (override.items) itemsSel = override.items;
  if (override.buttons) buttonsSel = override.buttons;

  const itemsSelFor = (widget) => {
    if (itemsOverride || !sqsWidgets) return itemsSel;
    if (widget.closest('.user-items-list') && widget.closest('[data-sqsp-section="auto-layout"]'))
      return '.list-item';
    if (widget.closest('.gallery-grid-wrapper') || widget.closest('section.gallery-section'))
      return '.gallery-grid-item';
    return itemsSel;
  };

  const widgetsOf = (section) => {
    let nodes;
    if (sqsWidgets) {
      const blocks = [...section.querySelectorAll('.fe-block, .sqs-block')].filter((el) => {
        if (el.classList.contains('sqs-block') && el.closest('.fe-block')) return false;
        return true;
      });
      const extra = [];
      if (section.matches('[data-sqsp-section="auto-layout"]')) {
        for (const list of section.querySelectorAll('.user-items-list')) {
          for (const child of list.children) {
            if (child.tagName === 'STYLE' || child.tagName === 'SCRIPT') continue;
            extra.push(child);
          }
        }
      }
      if (section.matches('.gallery-section'))
        extra.push(...section.querySelectorAll('.gallery-grid-wrapper'));
      const extras = extra.filter(visible);
      const kept = blocks.filter((el) => !extras.some((wrap) => wrap === el || wrap.contains(el)));
      nodes = [...new Set([...kept, ...extras])].sort(documentOrder);
    } else if (widgetsDirect) {
      const sel = widgetsSel.replace(/^:scope\s*>\s*/, '');
      nodes = [...section.children].filter((el) => sel === '*' || el.matches(sel));
    } else nodes = [...section.querySelectorAll(widgetsSel)];
    return nodes.filter(visible).map((el) => ({
      box: boxOf(el),
      items: itemsIn(el, itemsSelFor(el)),
    }));
  };

  const measureSections = (selector) =>
    [...doc.querySelectorAll(selector)].filter(visible).map((section) => {
      const box = boxOf(section);
      const widgets = widgetsOf(section);
      const tops = widgets.map((w) => w.box.top);
      const bottoms = widgets.map((w) => w.box.bottom);
      return {
        height: box.height,
        top: widgets.length ? Math.min(...tops) - box.top : box.height,
        bottom: widgets.length ? box.bottom - Math.max(...bottoms) : 0,
        cell: cellOf(section),
        widgets,
        buttons: buttonsIn(section, buttonsSel),
        id: sectionId(section),
        box: pageBoxOf(section),
      };
    });

  return {
    sections: measureSections(sectionsSel),
    footer: measureSections(footerSel),
  };
}

function overlapY(a, b) {
  return a.top < b.bottom && b.top < a.bottom;
}
function overlapX(a, b) {
  return a.left < b.right && b.left < a.right;
}

function neighbourPairs(boxes) {
  const pairs = [];
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    let right = null;
    let below = null;
    for (let j = 0; j < boxes.length; j++) {
      if (i === j) continue;
      const b = boxes[j];
      if (overlapY(a, b) && b.left >= a.right) {
        const gap = b.left - a.right;
        if (!right || gap < right.gap) right = { to: j, gap, axis: 'right' };
      }
      if (overlapX(a, b) && b.top >= a.bottom) {
        const gap = b.top - a.bottom;
        if (!below || gap < below.gap) below = { to: j, gap, axis: 'below' };
      }
    }
    if (right) pairs.push({ from: i, ...right });
    if (below) pairs.push({ from: i, ...below });
  }
  return pairs;
}

function gapOf(a, b, axis) {
  return axis === 'right' ? b.left - a.right : b.top - a.bottom;
}

function round(n) {
  return Math.round(n * 100) / 100;
}

function overTolerance(diff, tolerance) {
  return Math.abs(diff) > tolerance;
}

function touchMismatch(refGap, buildGap, cell) {
  const half = cell / 2;
  const refSep = refGap >= half;
  const buildSep = buildGap >= half;
  const refTouch = refGap <= 0;
  const buildTouch = buildGap <= 0;
  return (refSep && buildTouch) || (refTouch && buildSep);
}

function pairByOrder(a, b, mapPairs) {
  if (mapPairs) {
    const usedA = new Set();
    const usedB = new Set();
    const pairs = [];
    for (const m of mapPairs) {
      pairs.push({ reference: m.reference, build: m.build, widgets: m.widgets });
      usedA.add(m.reference);
      usedB.add(m.build);
    }
    const unmatched = [];
    for (let i = 0; i < a.length; i++)
      if (!usedA.has(i)) unmatched.push({ side: 'reference', index: i });
    for (let i = 0; i < b.length; i++)
      if (!usedB.has(i)) unmatched.push({ side: 'build', index: i });
    return { pairs, unmatched };
  }
  const n = Math.min(a.length, b.length);
  const pairs = [];
  for (let i = 0; i < n; i++) pairs.push({ reference: i, build: i });
  const unmatched = [];
  for (let i = n; i < a.length; i++) unmatched.push({ side: 'reference', index: i });
  for (let i = n; i < b.length; i++) unmatched.push({ side: 'build', index: i });
  return { pairs, unmatched };
}

function compareBoxes(refBoxes, buildBoxes, ctx, label) {
  const { unmatched } = pairByOrder(refBoxes, buildBoxes);
  for (const u of unmatched)
    ctx.unmatched.push({ ...ctx.where, item: `${label} ${u.index}`, side: u.side });
  const refPairs = neighbourPairs(refBoxes);
  for (const p of refPairs) {
    const rb = refBoxes[p.from];
    const rTo = refBoxes[p.to];
    const bb = buildBoxes[p.from];
    const bTo = buildBoxes[p.to];
    if (!rb || !rTo) continue;
    if (!bb || !bTo) {
      ctx.unmatched.push({
        ...ctx.where,
        item: `${label} ${p.from}-${p.to} ${p.axis}`,
        side: 'build',
      });
      continue;
    }
    const refGap = p.gap;
    const buildGap = gapOf(bb, bTo, p.axis);
    const diff = buildGap - refGap;
    const tolerance = ctx.tolerance ?? Math.max(1, ctx.cell);
    if (overTolerance(diff, tolerance) || touchMismatch(refGap, buildGap, ctx.cell))
      ctx.differences.push({
        ...ctx.where,
        item: `${label} ${p.from}-${p.to} ${p.axis}`,
        reference: round(refGap),
        build: round(buildGap),
        difference: round(diff),
      });
  }
}

function compareSection(ref, build, ctx) {
  const cell = build.cell || 1;
  const tolerance = ctx.tolerance ?? Math.max(1, cell);
  const local = { ...ctx, cell, tolerance, differences: ctx.differences, unmatched: ctx.unmatched };
  for (const key of ['height', 'top', 'bottom']) {
    const diff = build[key] - ref[key];
    if (overTolerance(diff, tolerance))
      ctx.differences.push({
        ...ctx.where,
        item: key,
        reference: round(ref[key]),
        build: round(build[key]),
        difference: round(diff),
      });
  }
  const btn = pairByOrder(ref.buttons, build.buttons);
  for (const u of btn.unmatched)
    ctx.unmatched.push({ ...ctx.where, item: `button ${u.index}`, side: u.side });
  for (const p of btn.pairs) {
    const rb = ref.buttons[p.reference];
    const bb = build.buttons[p.build];
    if (!rb || !bb) {
      ctx.unmatched.push({
        ...ctx.where,
        item: `button ${p.reference}/${p.build}`,
        side: rb ? 'build' : 'reference',
      });
      continue;
    }
    const diff = bb.height - rb.height;
    if (overTolerance(diff, tolerance))
      ctx.differences.push({
        ...ctx.where,
        item: `button ${p.reference} height`,
        reference: round(rb.height),
        build: round(bb.height),
        difference: round(diff),
      });
  }
  const widgetMap = ctx.widgetMap;
  const w = pairByOrder(ref.widgets, build.widgets, widgetMap);
  for (const u of w.unmatched)
    ctx.unmatched.push({ ...ctx.where, item: `widget ${u.index}`, side: u.side });
  const pairedRef = [];
  const pairedBuild = [];
  const indexRef = [];
  for (const p of w.pairs) {
    const rw = ref.widgets[p.reference];
    const bw = build.widgets[p.build];
    if (!rw || !bw) {
      ctx.unmatched.push({
        ...ctx.where,
        item: `widget ${p.reference}/${p.build}`,
        side: rw ? 'build' : 'reference',
      });
      continue;
    }
    pairedRef.push(rw.box);
    pairedBuild.push(bw.box);
    indexRef.push(p);
    compareBoxes(
      rw.items,
      bw.items,
      { ...local, where: { ...ctx.where, widget: p.reference } },
      'item',
    );
  }
  const refPairs = neighbourPairs(pairedRef);
  for (const p of refPairs) {
    const bb = pairedBuild[p.from];
    const bTo = pairedBuild[p.to];
    const refGap = p.gap;
    const buildGap = gapOf(bb, bTo, p.axis);
    const diff = buildGap - refGap;
    if (overTolerance(diff, tolerance) || touchMismatch(refGap, buildGap, cell))
      ctx.differences.push({
        ...ctx.where,
        item: `widget ${indexRef[p.from].reference}-${indexRef[p.to].reference} ${p.axis}`,
        reference: round(refGap),
        build: round(buildGap),
        difference: round(diff),
      });
  }
}

function padValue(section, key) {
  if (!section?.widgets?.length) return null;
  return round(section[key]);
}

function summaryRow(page, viewport, section, ref, build) {
  const topRef = padValue(ref, 'top');
  const topBuild = padValue(build, 'top');
  const botRef = padValue(ref, 'bottom');
  const botBuild = padValue(build, 'bottom');
  return {
    page,
    viewport,
    section,
    id: build.id || '',
    top: {
      reference: topRef,
      build: topBuild,
      difference: topRef == null || topBuild == null ? null : round(topBuild - topRef),
    },
    bottom: {
      reference: botRef,
      build: botBuild,
      difference: botRef == null || botBuild == null ? null : round(botBuild - botRef),
    },
  };
}

export function compareMeasurements(reference, build, opts = {}) {
  const differences = [];
  const unmatched = [];
  const summary = [];
  if (!reference?.sections?.length && !reference?.footer?.length)
    throw fail('empty measurement: no sections found on the reference');
  if (!build?.sections?.length && !build?.footer?.length)
    throw fail('empty measurement: no sections found on the build');

  const run = (kind, refList, buildList, mapPairs) => {
    if (!refList.length && !buildList.length) return;
    if (!refList.length || !buildList.length) {
      unmatched.push({
        page: opts.page,
        viewport: opts.viewport,
        section: kind,
        item: kind,
        side: refList.length ? 'build' : 'reference',
      });
      return;
    }
    const { pairs, unmatched: extra } = pairByOrder(refList, buildList, mapPairs);
    for (const u of extra)
      unmatched.push({
        page: opts.page,
        viewport: opts.viewport,
        section: `${kind} ${u.index}`,
        item: kind,
        side: u.side,
      });
    for (const p of pairs) {
      const ref = refList[p.reference];
      const bld = buildList[p.build];
      if (!ref || !bld) {
        unmatched.push({
          page: opts.page,
          viewport: opts.viewport,
          section: `${kind} ${p.reference}/${p.build}`,
          item: kind,
          side: ref ? 'build' : 'reference',
        });
        continue;
      }
      const label = `${kind} ${p.reference}/${p.build}`;
      summary.push(summaryRow(opts.page, opts.viewport, label, ref, bld));
      compareSection(ref, bld, {
        differences,
        unmatched,
        tolerance: opts.tolerance,
        widgetMap: p.widgets,
        where: {
          page: opts.page,
          viewport: opts.viewport,
          section: label,
        },
      });
    }
  };

  run('section', reference.sections || [], build.sections || [], opts.sections);
  run('footer', reference.footer || [], build.footer || [], opts.footer);
  return { differences, unmatched, summary };
}

export function fileSafe(value) {
  const safe = String(value ?? '')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return safe || 'section';
}

export function pageSlug(route) {
  const trimmed = String(route ?? '')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\//g, '-');
  return trimmed ? fileSafe(trimmed) : 'home';
}

export function shotStem({ viewport, page, n, section, footer = false }) {
  const pageName = footer ? 'footer' : pageSlug(page);
  return `${viewport}-${pageName}-${n}-${fileSafe(section)}`;
}

function shotPaths(dir, stem) {
  return {
    reference: path.join(dir, `${stem}-ref.png`),
    build: path.join(dir, `${stem}-build.png`),
    pair: path.join(dir, `${stem}-pair.jpg`),
  };
}

function rowShotKey(row) {
  return `${row.page}\0${row.viewport}\0${row.section}`;
}

function attachShots(report, shots) {
  const map = new Map(shots.map((s) => [rowShotKey(s), s.shot]));
  for (const row of [...(report.differences || []), ...(report.unmatched || [])]) {
    const shot = map.get(rowShotKey(row));
    if (shot) row.shot = shot;
  }
}

function padText(value) {
  return value == null ? 'empty' : String(value);
}

function formatReport(report) {
  const lines = [];
  for (const s of report.summary || [])
    lines.push(
      `summary ${s.page} ${s.viewport} ${s.section} ${s.id}: top reference ${padText(s.top.reference)}, build ${padText(s.top.build)}, difference ${padText(s.top.difference)}; bottom reference ${padText(s.bottom.reference)}, build ${padText(s.bottom.build)}, difference ${padText(s.bottom.difference)}`,
    );
  for (const h of report.headers || [])
    lines.push(
      `header ${h.page} ${h.width}: reference ${h.reference.width}x${h.reference.height}, build ${h.build.width}x${h.build.height}, difference ${h.difference}${h.shot ? ` ${h.shot.pair}` : ''}`,
    );
  for (const e of report.errors || [])
    lines.push(`failed ${e.page} ${e.viewport} ${e.side}: ${e.error}`);
  for (const w of report.warnings || [])
    lines.push(`warning ${w.page} ${w.viewport} ${w.side}: ${w.warning}`);
  for (const s of report.skipped || [])
    lines.push(s === '/404/' ? 'skipped 404 route: /404/' : `skipped dynamic route: ${s}`);
  for (const u of report.unmatched || [])
    lines.push(
      `unmatched ${u.item} on ${u.side}: ${u.page} ${u.viewport} ${u.section}${u.widget != null ? ` widget ${u.widget}` : ''}${u.shot ? ` ${u.shot.pair}` : ''}`,
    );
  for (const d of report.differences || [])
    lines.push(
      `${d.page} ${d.viewport} ${d.section} ${d.item}: reference ${d.reference}, build ${d.build}, difference ${d.difference}${d.shot ? ` ${d.shot.pair}` : ''}`,
    );
  if (
    !(report.summary || []).length &&
    !(report.headers || []).length &&
    !(report.errors || []).length &&
    !(report.warnings || []).length &&
    !(report.skipped || []).length &&
    !(report.unmatched || []).length &&
    !(report.differences || []).length
  )
    lines.push('no differences');
  return lines.join('\n');
}

function matchedPairs(refList, buildList, mapPairs) {
  return pairByOrder(refList || [], buildList || [], mapPairs).pairs.filter(
    (p) => refList?.[p.reference] && buildList?.[p.build],
  );
}

function isSectionRow(row) {
  if (row.item === 'height' || row.item === 'top' || row.item === 'bottom') return true;
  if (row.item === 'section' || row.item === 'footer') return true;
  return false;
}

function applySectionsOnly(report) {
  return {
    summary: report.summary,
    errors: report.errors,
    warnings: report.warnings,
    skipped: report.skipped,
    unmatched: (report.unmatched || []).filter(isSectionRow),
    differences: (report.differences || []).filter(isSectionRow),
    headers: [],
  };
}

async function hideSelectors(page, selectors) {
  if (!selectors?.length) return;
  await page.evaluate((sels) => {
    for (const sel of sels) {
      for (const el of document.querySelectorAll(sel)) el.style.visibility = 'hidden';
    }
  }, selectors);
}

function clipOf(box) {
  return {
    x: Math.max(0, box?.x ?? 0),
    y: Math.max(0, box?.y ?? 0),
    width: Math.max(1, box?.width ?? 1),
    height: Math.max(1, box?.height ?? 1),
  };
}

async function cropPng(page, box, file) {
  await page.screenshot({ path: file, fullPage: true, clip: clipOf(box), type: 'png' });
}

async function headerBox(page) {
  return page.evaluate(() => {
    const el = document.querySelector('header[data-header], header');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const sx = window.scrollX || window.pageXOffset || 0;
    const sy = window.scrollY || window.pageYOffset || 0;
    return { x: r.left + sx, y: r.top + sy, width: r.width, height: r.height };
  });
}

async function decodePairImages(page) {
  return page.evaluate(async () => {
    const a = document.getElementById('ref');
    const b = document.getElementById('build');
    try {
      await a.decode();
      await b.decode();
    } catch {
      return false;
    }
    return Boolean(a.naturalWidth && b.naturalWidth);
  });
}

async function writePair(browser, referenceFile, buildFile, pairFile, quality) {
  const page = await browser.newPage();
  try {
    const refData = fs.readFileSync(referenceFile).toString('base64');
    const buildData = fs.readFileSync(buildFile).toString('base64');
    await page.setContent(
      `<!doctype html><html><body style="margin:0;background:#fff"><div id="pair" style="display:flex;align-items:flex-start"><img id="ref" alt="" src="data:image/png;base64,${refData}"><img id="build" alt="" src="data:image/png;base64,${buildData}"></div></body></html>`,
    );
    if (!(await decodePairImages(page))) throw fail('screenshot failure: image decode');
    const width = await page.evaluate(() =>
      Math.max(
        document.getElementById('ref').naturalWidth,
        document.getElementById('build').naturalWidth,
      ),
    );
    await page.evaluate((w) => {
      const pair = document.getElementById('pair');
      pair.style.width = `${w * 2}px`;
      pair.style.display = 'flex';
      for (const id of ['ref', 'build']) {
        const img = document.getElementById(id);
        img.style.display = 'block';
        img.style.width = `${w}px`;
        img.style.height = 'auto';
        img.style.flexShrink = '0';
        img.style.flexGrow = '0';
      }
    }, width);
    const size = await page.evaluate(() => {
      const el = document.getElementById('pair');
      return { width: Math.ceil(el.scrollWidth), height: Math.ceil(el.scrollHeight) };
    });
    await page.setViewportSize({
      width: Math.max(1, size.width),
      height: Math.max(1, size.height),
    });
    if (!(await decodePairImages(page))) throw fail('screenshot failure: image decode');
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(resolve));
        }),
    );
    await page.screenshot({
      path: pairFile,
      type: 'jpeg',
      quality,
      clip: { x: 0, y: 0, width: Math.max(1, size.width), height: Math.max(1, size.height) },
    });
  } finally {
    await page.close();
  }
}

async function measureLoaded(page, kind, selectors) {
  return page.evaluate(
    ({ source, opts }) =>
      new Function('doc', 'opts', `return (${source})(doc, opts)`)(document, opts),
    {
      source: measureDocument.toString(),
      opts: {
        kind,
        selectors,
        buildSelectors: BUILD_SELECTORS,
        sqsButtons: SQS_BUTTONS,
      },
    },
  );
}

async function resolvePlaywright(root) {
  const anchors = [enginePath('package.json'), path.join(root, 'package.json')];
  for (const anchor of anchors) {
    if (!fs.existsSync(anchor)) continue;
    try {
      const file = createRequire(anchor).resolve('playwright');
      return await import(pathToFileURL(file).href);
    } catch {
      // try the site next
    }
  }
  return null;
}

async function settleDocument() {
  const abort = { stop: false };
  window.__spacingCheckSettleAbort = abort;
  const start = Date.now();
  const limit = 15000;
  const timedOut = () => abort.stop || Date.now() - start >= limit;
  const frames = (n) =>
    new Promise((resolve) => {
      const step = (left) => {
        if (left <= 0 || abort.stop) resolve();
        else requestAnimationFrame(() => step(left - 1));
      };
      step(n);
    });
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const pageHeight = () =>
    Math.max(
      document.body ? document.body.scrollHeight : 0,
      document.documentElement ? document.documentElement.scrollHeight : 0,
    );
  const scrollInstant = (y) => {
    window.scrollTo({ top: y, left: 0, behavior: 'instant' });
  };
  const near = (a, b) => Math.abs(a - b) <= 0.5;
  const sameLayout = (a, b) => {
    if (!a || !b || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!near(a[i], b[i])) return false;
    return true;
  };
  const layoutSnapshot = () => {
    const nums = [pageHeight()];
    const pushBox = (el) => {
      const r = el.getBoundingClientRect();
      nums.push(r.top, r.left, r.right, r.bottom, r.width, r.height);
    };
    for (const section of document.querySelectorAll('section')) {
      pushBox(section);
      for (const widget of section.children) pushBox(widget);
    }
    return nums;
  };
  const waitLayoutQuiet = async (quietMs, capMs) => {
    const capAt = capMs == null ? Infinity : Date.now() + capMs;
    let last = layoutSnapshot();
    let lastChange = Date.now();
    while (!timedOut() && Date.now() < capAt) {
      await sleep(20);
      if (timedOut()) return;
      const next = layoutSnapshot();
      if (!sameLayout(last, next)) {
        last = next;
        lastChange = Date.now();
      } else if (Date.now() - lastChange >= quietMs) return;
    }
  };
  const finiteAnimations = () => {
    if (!document.getAnimations) return [];
    return document.getAnimations().filter((anim) => {
      if (anim.playState === 'paused' || anim.playState === 'finished' || anim.playState === 'idle')
        return false;
      const timing = anim.effect && anim.effect.getTiming ? anim.effect.getTiming() : {};
      if (timing.iterations === Infinity) return false;
      const timeline = anim.timeline;
      if (timeline && document.timeline && timeline !== document.timeline) return false;
      return anim.playState === 'running' || anim.playState === 'pending';
    });
  };
  const animationsReady = async () => {
    const pending = finiteAnimations();
    await Promise.all(
      pending.map((anim) =>
        anim.finished && typeof anim.finished.then === 'function'
          ? anim.finished.then(
              () => {},
              () => {},
            )
          : Promise.resolve(),
      ),
    );
  };
  const afterScroll = async () => {
    await frames(2);
    if (timedOut()) return;
    await sleep(150);
    if (timedOut()) return;
    await waitLayoutQuiet(100, 500);
  };
  const imageSrc = (img) => img.currentSrc || img.getAttribute('src') || img.src;
  const imageRendered = (img) => {
    const rects = typeof img.getClientRects === 'function' ? Array.from(img.getClientRects()) : [];
    if (!rects.some((r) => r.width > 0 || r.height > 0)) return false;
    if (window.getComputedStyle(img).visibility === 'hidden') return false;
    for (let n = img; n && n.nodeType === 1; n = n.parentElement) {
      if (window.getComputedStyle(n).display === 'none') return false;
    }
    return true;
  };
  const pendingImageSrcs = () => {
    const srcs = [];
    for (const img of document.images) {
      if (!imageRendered(img)) continue;
      const src = imageSrc(img);
      if (!src || img.complete) continue;
      srcs.push(src);
    }
    return srcs;
  };
  const imagesReady = async () => {
    const imgs = [...document.images].filter(imageRendered);
    await Promise.all(
      imgs.map(async (img) => {
        if (!imageSrc(img)) return;
        if (!img.complete) {
          await new Promise((resolve) => {
            const done = () => resolve();
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          });
        }
        try {
          if (img.decode) await img.decode();
        } catch {
          return;
        }
      }),
    );
  };
  const boxNums = (el) => {
    const r = el.getBoundingClientRect();
    return [r.top, r.left, r.right, r.bottom, r.width, r.height];
  };
  const topBoxes = () => {
    const items = [];
    let s = 0;
    for (const section of document.querySelectorAll('section')) {
      items.push({ name: 'section ' + s, nums: boxNums(section), el: section });
      let w = 0;
      for (const widget of section.children) {
        items.push({ name: 'section ' + s + ' child ' + w, nums: boxNums(widget), el: widget });
        w += 1;
      }
      s += 1;
    }
    return items;
  };
  const sameBoxes = (a, b) => {
    if (!a || !b || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i].nums.length !== b[i].nums.length) return false;
      for (let j = 0; j < a[i].nums.length; j++) if (!near(a[i].nums[j], b[i].nums[j])) return false;
    }
    return true;
  };
  const differingBoxNames = (a, b) => {
    if (!a || !b) return ['layout'];
    if (a.length !== b.length) return ['box count'];
    const names = [];
    for (let i = 0; i < a.length; i++) {
      let diff = a[i].nums.length !== b[i].nums.length;
      if (!diff) {
        for (let j = 0; j < a[i].nums.length; j++)
          if (!near(a[i].nums[j], b[i].nums[j])) diff = true;
      }
      if (diff) names.push(a[i].name);
    }
    return names;
  };
  const pendingAboveFoldSrcs = () => {
    const view = window.innerHeight || 0;
    const srcs = [];
    for (const img of document.images) {
      if (!imageRendered(img)) continue;
      const src = imageSrc(img);
      if (!src || img.complete) continue;
      const r = img.getBoundingClientRect();
      if (r.bottom > 0 && r.top < view) srcs.push(src);
    }
    return srcs;
  };
  const lazyMediaLoaded = (srcs) => {
    if (!srcs.length) return false;
    for (const img of document.images) {
      const src = imageSrc(img);
      if (src && srcs.includes(src) && img.complete) return true;
    }
    return false;
  };
  const boxHoldsLazyMedia = (el, srcs) => {
    if (!el || !srcs.length) return false;
    const imgs =
      el.tagName === 'IMG' ? [el] : [...(el.querySelectorAll ? el.querySelectorAll('img') : [])];
    return imgs.some((img) => srcs.includes(imageSrc(img)));
  };
  const restoreMatches = (initial, current, pendingSrcs) => {
    if (sameBoxes(initial, current)) return true;
    if (!lazyMediaLoaded(pendingSrcs) || initial.length !== current.length) return false;
    for (let i = 0; i < initial.length; i++) {
      let diff = initial[i].nums.length !== current[i].nums.length;
      if (!diff) {
        for (let j = 0; j < initial[i].nums.length; j++)
          if (!near(initial[i].nums[j], current[i].nums[j])) diff = true;
      }
      if (diff && !boxHoldsLazyMedia(current[i].el, pendingSrcs) && !boxHoldsLazyMedia(initial[i].el, pendingSrcs))
        return false;
    }
    return true;
  };
  const quietAll = async () => {
    const quietMs = 300;
    let lastChange = Date.now();
    let lastLayout = layoutSnapshot();
    let lastAnims = document.getAnimations ? document.getAnimations().length : 0;
    while (!timedOut()) {
      if (finiteAnimations().length) await animationsReady();
      if (timedOut()) return;
      const layout = layoutSnapshot();
      const anims = document.getAnimations ? document.getAnimations().length : 0;
      if (!sameLayout(layout, lastLayout) || anims !== lastAnims) {
        lastLayout = layout;
        lastAnims = anims;
        lastChange = Date.now();
      }
      if (Date.now() - lastChange >= quietMs) return;
      await sleep(20);
    }
  };
  const settleBottom = async () => {
    await imagesReady();
    if (timedOut()) return;
    await animationsReady();
    if (timedOut()) return;
    await quietAll();
  };
  const scrollThrough = async (fromY) => {
    const view = Math.max(1, window.innerHeight || 1);
    let y = fromY;
    while (!timedOut()) {
      const height = pageHeight();
      const maxY = Math.max(0, height - view);
      if (y > maxY) y = maxY;
      if (timedOut()) return;
      scrollInstant(y);
      await afterScroll();
      if (timedOut()) return;
      if (y >= maxY) {
        if (timedOut()) return;
        scrollInstant(maxY);
        await afterScroll();
        if (timedOut()) return;
        await settleBottom();
        if (timedOut()) return;
        if (pageHeight() > height + 1) {
          y = maxY;
          continue;
        }
        break;
      }
      y += view;
    }
  };
  const waitTopRestore = async (initial, pendingSrcs) => {
    const quietMs = 300;
    let last = topBoxes();
    let lastChange = Date.now();
    while (!timedOut()) {
      if (finiteAnimations().length) await animationsReady();
      if (timedOut()) return false;
      const next = topBoxes();
      if (!sameBoxes(last, next)) {
        last = next;
        lastChange = Date.now();
      }
      if (restoreMatches(initial, next, pendingSrcs) && Date.now() - lastChange >= quietMs)
        return true;
      await sleep(20);
    }
    return false;
  };
  let restoreWarning = null;
  let restoreStarted = false;
  let restored = false;
  let topSnap = [];
  let pendingTopSrcs = [];
  const settleTop = async () => {
    if (timedOut()) return;
    scrollInstant(0);
    await afterScroll();
    if (timedOut()) return;
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    if (timedOut()) return;
    await imagesReady();
    if (timedOut()) return;
    await animationsReady();
    if (timedOut()) return;
    restoreStarted = true;
    restored = await waitTopRestore(topSnap, pendingTopSrcs);
    if (timedOut()) return;
    if (!restored) {
      const diffs = differingBoxNames(topSnap, topBoxes());
      restoreWarning = diffs.length
        ? 'top layout restore: ' + diffs.join(' ')
        : 'top layout restore';
      await quietAll();
    }
  };
  const work = (async () => {
    if (timedOut()) return;
    scrollInstant(0);
    pendingTopSrcs = pendingAboveFoldSrcs();
    topSnap = topBoxes();
    await scrollThrough(0);
    if (timedOut()) return;
    await settleTop();
  })();
  const timer = sleep(limit).then(() => {
    abort.stop = true;
    return 'timeout';
  });
  const result = await Promise.race([work.then(() => 'ok'), timer]);
  abort.stop = true;
  scrollInstant(0);
  const timedOutNow = result === 'timeout' || Date.now() - start >= limit;
  if (restoreStarted && !restored && !restoreWarning) {
    const diffs = differingBoxNames(topSnap, topBoxes());
    restoreWarning = diffs.length ? 'top layout restore: ' + diffs.join(' ') : 'top layout restore';
  }
  return {
    timedOut: timedOutNow,
    incompleteImages: timedOutNow ? pendingImageSrcs() : [],
    restoreWarning,
  };
}

function settlingWarning(settled) {
  const srcs = [...new Set((settled?.incompleteImages || []).filter(Boolean))];
  return srcs.length ? `settling timeout: ${srcs.join(', ')}` : 'settling timeout';
}

function recordSettledWarnings(report, page, viewport, side, settled) {
  if (settled?.timedOut) recordWarning(report, page, viewport, side, settlingWarning(settled));
  if (settled?.restoreWarning)
    recordWarning(report, page, viewport, side, settled.restoreWarning);
}

async function loadPage(page, url) {
  const res = await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  if (!res || !res.ok())
    throw fail(`page-load failure: ${url} (${res ? res.status() : 'no response'})`);
  return page.evaluate(settleDocument);
}

function errorText(err) {
  return err?.message || String(err);
}

function recordError(report, page, viewport, side, err) {
  report.errors.push({ page, viewport, side, error: errorText(err) });
}

function recordWarning(report, page, viewport, side, warning) {
  report.warnings.push({ page, viewport, side, warning });
}

function emptyMeasurement(measured) {
  return !measured?.sections?.length && !measured?.footer?.length;
}

export async function spacingCheck(root, argv = [], deps = {}) {
  let values;
  try {
    values = parseSpacingCheckArgs(argv);
  } catch (err) {
    console.error(`ewcms spacing-check: ${err.message}`);
    return 2;
  }
  if (values.help) {
    console.log(HELP);
    return 0;
  }
  const siteRoot = values.root ? path.resolve(values.root) : root;
  if (!values.reference) {
    console.error('ewcms spacing-check: --reference <url> is required');
    return 2;
  }
  let tolerance;
  if (values.tolerance != null) {
    tolerance = Number(values.tolerance);
    if (!Number.isFinite(tolerance) || tolerance < 0) {
      console.error('ewcms spacing-check: --tolerance must be a number of pixels');
      return 2;
    }
  }
  if (argv.includes('--shots') && (values.shots == null || values.shots === '')) {
    console.error('ewcms spacing-check: --shots needs a dir');
    return 2;
  }
  if (values['full-page'] && !values.shots) {
    console.error('ewcms spacing-check: --full-page needs --shots');
    return 2;
  }
  let jpegQuality = 70;
  if (values['jpeg-quality'] != null) {
    jpegQuality = Number(values['jpeg-quality']);
    if (!Number.isInteger(jpegQuality) || jpegQuality < 1 || jpegQuality > 100) {
      console.error('ewcms spacing-check: --jpeg-quality must be an integer from 1 to 100');
      return 2;
    }
  }
  let headerWidths = HEADER_WIDTHS;
  const headerWidthsExplicit = values['header-widths'] != null;
  if (headerWidthsExplicit) {
    try {
      headerWidths = parseHeaderWidths(values['header-widths']);
    } catch (err) {
      console.error(`ewcms spacing-check: ${err.message}`);
      return 2;
    }
  }
  let mapping = {};
  if (values.map) {
    try {
      mapping = readMapping(path.resolve(siteRoot, values.map));
    } catch (err) {
      console.error(`ewcms spacing-check: ${err.message}`);
      return 2;
    }
  }
  let routes;
  try {
    routes = JSON.parse(fs.readFileSync(path.join(siteRoot, 'content', 'routes.json'), 'utf8'));
  } catch {
    if (!mapping.pages) {
      console.error('ewcms spacing-check: content/routes.json is missing or invalid');
      return 2;
    }
    routes = { routes: {} };
  }
  const { pages: staticPages, skipped } = staticRoutes(routes, { skip404: !mapping.pages });
  const pages = mapping.pages
    ? mapping.pages.map((p) => ({ reference: p.reference, build: p.build, map: p }))
    : staticPages.map((p) => ({ reference: p, build: p }));

  const loadPlaywright = deps.loadPlaywright ?? resolvePlaywright;
  const playwright = await loadPlaywright(siteRoot);
  if (!playwright?.chromium) {
    console.error(`ewcms spacing-check: ${PLAYWRIGHT_HELP}`);
    return 2;
  }

  const buildBase = values.build || 'http://localhost:4173';
  const report = {
    summary: [],
    errors: [],
    warnings: [],
    skipped,
    unmatched: [],
    differences: [],
    headers: [],
  };
  const shotsDir = values.shots ? path.resolve(siteRoot, values.shots) : null;
  const shotRows = [];
  const hide = mapping.hide || {};
  const checkHeaders = Boolean(shotsDir || headerWidthsExplicit);
  const sectionsOnly = Boolean(values['sections-only']);
  let browser;
  let started = false;
  try {
    const launch = { headless: true };
    if (process.env.CHROME) launch.executablePath = process.env.CHROME;
    try {
      browser = await playwright.chromium.launch(launch);
    } catch (err) {
      console.error(`ewcms spacing-check: ${BROWSER_HELP} (${err.message})`);
      return 2;
    }
    started = true;
    if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    for (const viewport of VIEWPORTS) {
      const page = await context.newPage();
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      for (const entry of pages) {
        const refUrl = pageUrl(values.reference, entry.reference);
        const buildUrl = pageUrl(buildBase, entry.build);
        let reference;
        let build;
        try {
          const settled = await loadPage(page, refUrl);
          recordSettledWarnings(report, entry.build, viewport.name, 'reference', settled);
          reference = await measureLoaded(page, 'reference', mapping.referenceSelectors);
          if (emptyMeasurement(reference)) throw fail(`no sections found: ${refUrl}`);
        } catch (err) {
          recordError(report, entry.build, viewport.name, 'reference', err);
          continue;
        }
        try {
          const settled = await loadPage(page, buildUrl);
          recordSettledWarnings(report, entry.build, viewport.name, 'build', settled);
          build = await measureLoaded(page, 'build');
          if (emptyMeasurement(build)) throw fail(`no sections found: ${buildUrl}`);
        } catch (err) {
          recordError(report, entry.build, viewport.name, 'build', err);
          continue;
        }
        let compared;
        try {
          compared = compareMeasurements(reference, build, {
            page: entry.build,
            viewport: viewport.name,
            tolerance,
            sections: entry.map?.sections,
            footer: entry.map?.footer,
          });
        } catch (err) {
          recordError(report, entry.build, viewport.name, 'build', err);
          continue;
        }
        report.summary.push(...compared.summary);
        report.differences.push(...compared.differences);
        report.unmatched.push(...compared.unmatched);
        if (shotsDir) {
          try {
            const jobs = [];
            for (const kind of ['sections', 'footer']) {
              const pairs = matchedPairs(
                reference[kind],
                build[kind],
                kind === 'sections' ? entry.map?.sections : entry.map?.footer,
              );
              for (const p of pairs) {
                const built = build[kind][p.build];
                const stem = shotStem({
                  viewport: viewport.name,
                  page: entry.build,
                  n: p.build,
                  section: built.id,
                  footer: kind === 'footer',
                });
                jobs.push({
                  kind,
                  pair: p,
                  paths: shotPaths(shotsDir, stem),
                  section: `${kind === 'footer' ? 'footer' : 'section'} ${p.reference}/${p.build}`,
                });
              }
            }
            await hideSelectors(page, hide.build);
            for (const job of jobs)
              await cropPng(page, build[job.kind][job.pair.build].box, job.paths.build);
            if (values['full-page']) {
              const full = shotPaths(shotsDir, `${viewport.name}-${pageSlug(entry.build)}-full`);
              await page.screenshot({ path: full.build, fullPage: true, type: 'png' });
            }
            const settled = await loadPage(page, refUrl);
            recordSettledWarnings(report, entry.build, viewport.name, 'reference', settled);
            await hideSelectors(page, hide.reference);
            for (const job of jobs)
              await cropPng(page, reference[job.kind][job.pair.reference].box, job.paths.reference);
            if (values['full-page']) {
              const full = shotPaths(shotsDir, `${viewport.name}-${pageSlug(entry.build)}-full`);
              await page.screenshot({ path: full.reference, fullPage: true, type: 'png' });
              await writePair(browser, full.reference, full.build, full.pair, jpegQuality);
            }
            for (const job of jobs) {
              await writePair(
                browser,
                job.paths.reference,
                job.paths.build,
                job.paths.pair,
                jpegQuality,
              );
              shotRows.push({
                page: entry.build,
                viewport: viewport.name,
                section: job.section,
                shot: job.paths,
              });
            }
          } catch (err) {
            recordError(report, entry.build, viewport.name, 'build', err);
          }
        }
      }
      await page.close();
    }
    if (checkHeaders) {
      const home = pages.find((p) => p.build === '/' || p.build === '') || {
        reference: '/',
        build: '/',
      };
      const page = await context.newPage();
      for (const width of headerWidths) {
        await page.setViewportSize({ width, height: HEADER_HEIGHT });
        const paths = shotsDir ? shotPaths(shotsDir, `header-${width}`) : null;
        let refHeader;
        let buildHeader;
        try {
          const settled = await loadPage(page, pageUrl(values.reference, home.reference));
          recordSettledWarnings(report, home.build, String(width), 'reference', settled);
          if (shotsDir) await hideSelectors(page, hide.reference);
          refHeader = await headerBox(page);
          if (!refHeader)
            throw fail(`no header found: ${pageUrl(values.reference, home.reference)}`);
          if (shotsDir) await cropPng(page, refHeader, paths.reference);
        } catch (err) {
          recordError(report, home.build, String(width), 'reference', err);
          continue;
        }
        try {
          const settled = await loadPage(page, pageUrl(buildBase, home.build));
          recordSettledWarnings(report, home.build, String(width), 'build', settled);
          if (shotsDir) await hideSelectors(page, hide.build);
          buildHeader = await headerBox(page);
          if (!buildHeader) throw fail(`no header found: ${pageUrl(buildBase, home.build)}`);
          if (shotsDir) await cropPng(page, buildHeader, paths.build);
        } catch (err) {
          recordError(report, home.build, String(width), 'build', err);
          continue;
        }
        const row = {
          page: home.build,
          width,
          reference: { width: refHeader.width, height: refHeader.height },
          build: { width: buildHeader.width, height: buildHeader.height },
          difference: round(buildHeader.height - refHeader.height),
        };
        if (shotsDir) {
          try {
            await writePair(browser, paths.reference, paths.build, paths.pair, jpegQuality);
            row.shot = paths;
          } catch (err) {
            recordError(report, home.build, String(width), 'build', err);
          }
        }
        report.headers.push(row);
      }
      await page.close();
    }
  } catch (err) {
    if (!started) {
      console.error(`ewcms spacing-check: ${err.message}`);
      return 2;
    }
    recordError(report, '', '', 'build', err);
  } finally {
    if (browser) await browser.close();
  }

  attachShots(report, shotRows);
  const output = sectionsOnly ? applySectionsOnly(report) : report;
  const text = formatReport(output);
  console.log(text);
  if (values.json)
    fs.writeFileSync(path.resolve(siteRoot, values.json), JSON.stringify(output, null, 2));
  if (output.errors.length) return 2;
  return output.differences.length || output.unmatched.length ? 1 : 0;
}
