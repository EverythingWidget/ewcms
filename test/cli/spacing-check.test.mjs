import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseHTML } from 'linkedom';
import { parse } from 'espree';
import * as eslintScope from 'eslint-scope';
import globals from 'globals';
import { tempDir } from '../helpers/temp-dir.mjs';
import {
  compareMeasurements,
  fileSafe,
  measureDocument,
  pageSlug,
  readMapping,
  shotStem,
  spacingCheck,
} from '../../src/cli/spacing-check.mjs';

const MODULE = fileURLToPath(new URL('../../src/cli/spacing-check.mjs', import.meta.url));

function box(left, top, width, height) {
  return { left, top, width, height, right: left + width, bottom: top + height };
}

function widget(b, items = []) {
  return { box: b, items };
}

function section({ height, top, bottom, cell = 10, widgets = [], buttons = [] }) {
  return { height, top, bottom, cell, widgets, buttons };
}

function stubDom(html, layout) {
  const { document, window } = parseHTML(html);
  const styles = new Map();
  const apply = (el, spec) => {
    const b = spec.box;
    el.getBoundingClientRect = () => ({
      x: b.left,
      y: b.top,
      left: b.left,
      top: b.top,
      right: b.left + b.width,
      bottom: b.top + b.height,
      width: b.width,
      height: b.height,
      toJSON() {
        return this;
      },
    });
    styles.set(el, spec);
    for (const child of spec.children || []) {
      const node = typeof child.sel === 'string' ? el.querySelector(child.sel) : child.el;
      if (node) apply(node, child);
    }
  };
  for (const spec of layout) {
    const el = document.querySelector(spec.sel);
    if (el) apply(el, spec);
  }
  window.getComputedStyle = (el) => {
    const spec = styles.get(el) || {};
    return {
      display: spec.display || (el.hidden ? 'none' : 'block'),
      visibility: spec.visibility || 'visible',
      getPropertyValue: (name) => (name === '--cell' ? spec.cell || '10px' : ''),
    };
  };
  return document;
}

function site() {
  const root = tempDir('spacing-check-');
  fs.mkdirSync(path.join(root, 'content'));
  fs.writeFileSync(
    path.join(root, 'content', 'routes.json'),
    JSON.stringify({ version: 1, routes: { '/': 'pag-home' } }),
  );
  return root;
}

test('a thin visible line is included in the section top and bottom; hidden widgets are not', () => {
  const doc = stubDom(
    `<main data-router-view>
      <section class="sec">
        <div class="wgt" id="text"></div>
        <div class="wgt" id="line"></div>
        <div class="wgt" id="gone" hidden></div>
      </section>
    </main>`,
    [
      {
        sel: 'section.sec',
        box: box(0, 0, 400, 200),
        cell: '10px',
        children: [
          { sel: '#text', box: box(20, 40, 100, 30) },
          { sel: '#line', box: box(20, 180, 200, 1) },
          { sel: '#gone', box: box(20, 10, 50, 50) },
        ],
      },
    ],
  );
  const measured = measureDocument(doc, {
    kind: 'build',
    buildSelectors: {
      sections: '[data-router-view] > section.sec',
      footerSections: 'footer.site-footer section.sec',
      widgets: ':scope > .wgt',
      items: '[data-list-item]',
      buttons: '.btn, button',
    },
    sqsButtons: 'a.sqs-block-button-element, a.btn, button.btn, .list-item-content__button',
  });
  assert.equal(measured.sections.length, 1);
  assert.equal(measured.sections[0].top, 40);
  assert.equal(measured.sections[0].bottom, 19);
  assert.equal(measured.sections[0].widgets.length, 2);
});

test('a later pair of widgets that touch in the build but are separated in the reference is reported even when earlier pairs match', () => {
  const reference = {
    sections: [
      section({
        height: 200,
        top: 10,
        bottom: 10,
        widgets: [
          widget(box(0, 0, 40, 40)),
          widget(box(60, 0, 40, 40)),
          widget(box(0, 80, 40, 40)),
          widget(box(60, 80, 40, 40)),
        ],
      }),
    ],
    footer: [],
  };
  const build = {
    sections: [
      section({
        height: 200,
        top: 10,
        bottom: 10,
        widgets: [
          widget(box(0, 0, 40, 40)),
          widget(box(60, 0, 40, 40)),
          widget(box(0, 80, 40, 40)),
          widget(box(40, 80, 40, 40)),
        ],
      }),
    ],
    footer: [],
  };
  const { differences } = compareMeasurements(reference, build, {
    page: '/',
    viewport: 'desktop',
  });
  assert.ok(differences.some((d) => d.item === 'widget 2-3 right'));
  assert.equal(
    differences.some((d) => d.item === 'widget 0-1 right'),
    false,
  );
});

test('vertical neighbours that touch in the build but are separated in the reference are reported', () => {
  const reference = {
    sections: [
      section({
        height: 200,
        top: 10,
        bottom: 10,
        widgets: [widget(box(0, 0, 40, 40)), widget(box(0, 60, 40, 40))],
      }),
    ],
    footer: [],
  };
  const build = {
    sections: [
      section({
        height: 200,
        top: 10,
        bottom: 10,
        widgets: [widget(box(0, 0, 40, 40)), widget(box(0, 40, 40, 40))],
      }),
    ],
    footer: [],
  };
  const { differences } = compareMeasurements(reference, build, {
    page: '/',
    viewport: 'desktop',
  });
  assert.ok(differences.some((d) => d.item === 'widget 0-1 below'));
});

test('List items that touch in the build but are separated in the reference are reported', () => {
  const reference = {
    sections: [
      section({
        height: 200,
        top: 10,
        bottom: 10,
        widgets: [widget(box(0, 0, 200, 80), [box(0, 0, 40, 40), box(60, 0, 40, 40)])],
      }),
    ],
    footer: [],
  };
  const build = {
    sections: [
      section({
        height: 200,
        top: 10,
        bottom: 10,
        widgets: [widget(box(0, 0, 200, 80), [box(0, 0, 40, 40), box(40, 0, 40, 40)])],
      }),
    ],
    footer: [],
  };
  const { differences } = compareMeasurements(reference, build, {
    page: '/',
    viewport: 'desktop',
  });
  assert.ok(differences.some((d) => d.item === 'item 0-1 right'));
});

test('footer sections are compared', () => {
  const reference = {
    sections: [
      section({ height: 100, top: 10, bottom: 10, widgets: [widget(box(0, 10, 40, 40))] }),
    ],
    footer: [section({ height: 80, top: 8, bottom: 8, widgets: [widget(box(0, 8, 40, 40))] })],
  };
  const build = {
    sections: [
      section({ height: 100, top: 10, bottom: 10, widgets: [widget(box(0, 10, 40, 40))] }),
    ],
    footer: [section({ height: 120, top: 8, bottom: 8, widgets: [widget(box(0, 8, 40, 40))] })],
  };
  const { differences } = compareMeasurements(reference, build, {
    page: '/',
    viewport: 'desktop',
  });
  assert.ok(differences.some((d) => d.section.startsWith('footer') && d.item === 'height'));
});

test('explicit mapping pairs the chosen pages and sections', () => {
  const root = site();
  const file = path.join(root, 'map.json');
  fs.writeFileSync(
    file,
    JSON.stringify({
      pages: [
        {
          reference: '/old/',
          build: '/new/',
          sections: [{ reference: 1, build: 0 }],
        },
      ],
    }),
  );
  const mapping = readMapping(file);
  assert.equal(mapping.pages[0].reference, '/old/');
  assert.equal(mapping.pages[0].build, '/new/');
  const reference = {
    sections: [
      section({ height: 50, top: 5, bottom: 5, widgets: [widget(box(0, 5, 20, 20))] }),
      section({ height: 90, top: 5, bottom: 5, widgets: [widget(box(0, 5, 20, 20))] }),
    ],
    footer: [],
  };
  const build = {
    sections: [section({ height: 90, top: 5, bottom: 5, widgets: [widget(box(0, 5, 20, 20))] })],
    footer: [],
  };
  const { differences, unmatched } = compareMeasurements(reference, build, {
    page: '/new/',
    viewport: 'desktop',
    sections: mapping.pages[0].sections,
  });
  assert.deepEqual(differences, []);
  assert.ok(unmatched.some((u) => u.item === 'section' && u.side === 'reference'));
});

test('extra or missing sections and widgets are reported', () => {
  const reference = {
    sections: [
      section({
        height: 100,
        top: 10,
        bottom: 10,
        widgets: [widget(box(0, 10, 20, 20)), widget(box(40, 10, 20, 20))],
      }),
      section({ height: 80, top: 10, bottom: 10, widgets: [widget(box(0, 10, 20, 20))] }),
    ],
    footer: [],
  };
  const build = {
    sections: [
      section({
        height: 100,
        top: 10,
        bottom: 10,
        widgets: [widget(box(0, 10, 20, 20))],
      }),
    ],
    footer: [],
  };
  const { unmatched } = compareMeasurements(reference, build, { page: '/', viewport: 'phone' });
  assert.ok(unmatched.some((u) => u.item === 'section' && u.side === 'reference'));
  assert.ok(unmatched.some((u) => u.item === 'widget 1' && u.side === 'reference'));
});

test('differences within tolerance are not reported; larger ones are', () => {
  const reference = {
    sections: [
      section({ height: 100, top: 10, bottom: 10, widgets: [widget(box(0, 10, 20, 20))] }),
    ],
    footer: [],
  };
  const within = {
    sections: [
      section({ height: 108, top: 10, bottom: 10, widgets: [widget(box(0, 10, 20, 20))] }),
    ],
    footer: [],
  };
  const over = {
    sections: [
      section({ height: 120, top: 10, bottom: 10, widgets: [widget(box(0, 10, 20, 20))] }),
    ],
    footer: [],
  };
  assert.deepEqual(
    compareMeasurements(reference, within, { page: '/', viewport: 'desktop' }).differences,
    [],
  );
  const { differences } = compareMeasurements(reference, over, { page: '/', viewport: 'desktop' });
  assert.ok(differences.some((d) => d.item === 'height' && d.difference === 20));
});

test('invalid mapping fails with an error rather than a successful report', async () => {
  const root = site();
  fs.writeFileSync(path.join(root, 'map.json'), '{');
  const code = await spacingCheck(root, [
    '--reference',
    'http://example.test',
    '--map',
    'map.json',
  ]);
  assert.equal(code, 2);
});

test('an empty measurement fails with an error rather than a successful report', () => {
  assert.throws(
    () => compareMeasurements({ sections: [], footer: [] }, { sections: [], footer: [] }),
    /empty measurement/,
  );
});

test('missing Playwright fails with an error rather than a successful report', async () => {
  const root = site();
  const code = await spacingCheck(root, ['--reference', 'http://example.test'], {
    loadPlaywright: async () => null,
  });
  assert.equal(code, 2);
});

test('importing the module does not load Playwright', () => {
  const r = spawnSync(
    process.execPath,
    [
      '-e',
      `await import(${JSON.stringify(pathToFileURL(MODULE).href)});
       const { createRequire } = await import('node:module');
       const req = createRequire(${JSON.stringify(MODULE)});
       const hit = Object.keys(req.cache).some((k) => k.includes('playwright'));
       if (hit) process.exit(1);`,
    ],
    { encoding: 'utf8' },
  );
  assert.equal(r.status, 0, r.stderr || r.stdout);
});

const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

function measuredSection({ id, height = 100, pageBox = { x: 0, y: 80, width: 400, height: 100 } }) {
  return {
    ...section({ height, top: 10, bottom: 10, widgets: [widget(box(0, 10, 20, 20))] }),
    id,
    box: pageBox,
  };
}

function fakePlaywright({ reference, build, shots }) {
  const makePage = () => {
    let url = '';
    const page = {
      async goto(next) {
        url = next;
        return { ok: () => true, status: () => 200 };
      },
      async setViewportSize() {},
      async close() {},
      async setContent() {},
      async waitForFunction() {},
      async evaluate(fn, arg) {
        if (arg?.source) return arg.opts?.kind === 'reference' ? reference : build;
        const src = Function.prototype.toString.call(fn);
        if (src.includes('scrollTo') || src.includes('__spacingCheckSettleAbort'))
          return { timedOut: false };
        if (src.includes('visibility')) {
          shots?.hidden.push(arg);
          return;
        }
        if (src.includes('data-header')) return { x: 0, y: 0, width: 400, height: 60 };
        if (src.includes('.decode')) return true;
        if (src.includes('naturalWidth')) return 400;
        if (src.includes('scrollWidth')) return { width: 800, height: 100 };
        if (src.includes('style.width') || src.includes('flexShrink')) return;
        if (src.includes('requestAnimationFrame')) return;
        return undefined;
      },
      async screenshot(opts = {}) {
        shots?.calls.push({ url, ...opts });
        if (opts.path)
          fs.writeFileSync(opts.path, opts.type === 'jpeg' ? Buffer.from('jpeg') : PNG);
      },
    };
    return page;
  };
  return {
    chromium: {
      async launch() {
        return {
          async newContext() {
            return { newPage: async () => makePage() };
          },
          async newPage() {
            return makePage();
          },
          async close() {},
        };
      },
    },
  };
}

function matchingSides({ id = 'hero', height = 100 } = {}) {
  const measured = {
    sections: [measuredSection({ id, height })],
    footer: [],
  };
  return { reference: measured, build: { ...measured, sections: [...measured.sections] } };
}

async function withLog(fn) {
  const lines = [];
  const orig = console.log;
  console.log = (...args) => lines.push(args.join(' '));
  try {
    const code = await fn();
    return { code, text: lines.join('\n') };
  } finally {
    console.log = orig;
  }
}

test('--shots needs a dir', async () => {
  const root = site();
  const code = await spacingCheck(root, ['--reference', 'http://example.test', '--shots']);
  assert.equal(code, 2);
});

test('--jpeg-quality outside 1-100 exits 2', async () => {
  const root = site();
  assert.equal(
    await spacingCheck(root, ['--reference', 'http://example.test', '--jpeg-quality', '0']),
    2,
  );
  assert.equal(
    await spacingCheck(root, ['--reference', 'http://example.test', '--jpeg-quality', '101']),
    2,
  );
});

test('--full-page without --shots exits 2', async () => {
  const root = site();
  const code = await spacingCheck(root, ['--reference', 'http://example.test', '--full-page']);
  assert.equal(code, 2);
});

test('file names: route / and /over-ons/ with section ids', () => {
  assert.equal(pageSlug('/'), 'home');
  assert.equal(pageSlug('/over-ons/'), 'over-ons');
  assert.equal(
    shotStem({ viewport: 'desktop', page: '/', n: 0, section: 'hero' }),
    'desktop-home-0-hero',
  );
  assert.equal(
    shotStem({ viewport: 'phone', page: '/over-ons/', n: 1, section: 'about' }),
    'phone-over-ons-1-about',
  );
  assert.equal(
    shotStem({ viewport: 'desktop', page: '/', n: 0, section: 'sec-foot', footer: true }),
    'desktop-footer-0-sec-foot',
  );
  assert.equal(fileSafe('hero/main?'), 'hero-main');
  assert.equal(
    shotStem({ viewport: 'desktop', page: '/over ons/', n: 0, section: 'a b' }),
    'desktop-over-ons-0-a-b',
  );
});

test('mapping hide is read and validated; absent is fine', () => {
  const root = site();
  const file = path.join(root, 'map.json');
  fs.writeFileSync(file, JSON.stringify({ pages: [{ reference: '/', build: '/' }] }));
  assert.equal(readMapping(file).hide, undefined);
  fs.writeFileSync(file, JSON.stringify({ hide: { reference: ['.cookie'], build: ['#banner'] } }));
  assert.deepEqual(readMapping(file).hide, { reference: ['.cookie'], build: ['#banner'] });
  fs.writeFileSync(file, JSON.stringify({ hide: { reference: '.cookie' } }));
  assert.throws(() => readMapping(file), /hide\.reference must be an array of strings/);
  fs.writeFileSync(file, JSON.stringify({ hide: { build: [1] } }));
  assert.throws(() => readMapping(file), /hide\.build must be an array of strings/);
});

test('a row with a shot prints its pair path; JSON has shot; without --shots output is unchanged', async () => {
  const root = site();
  const sides = {
    reference: {
      sections: [measuredSection({ id: 'hero', height: 100 })],
      footer: [],
    },
    build: {
      sections: [measuredSection({ id: 'hero', height: 140 })],
      footer: [],
    },
  };
  const shotsDir = path.join(root, 'shots');
  const fake = fakePlaywright({ ...sides, shots: { calls: [], hidden: [] } });
  const withShots = await withLog(() =>
    spacingCheck(
      root,
      ['--reference', 'http://example.test', '--shots', shotsDir, '--json', 'report.json'],
      { loadPlaywright: async () => fake },
    ),
  );
  const pair = path.join(shotsDir, 'desktop-home-0-hero-pair.jpg');
  assert.equal(withShots.code, 1);
  assert.match(withShots.text, new RegExp(pair.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  const json = JSON.parse(fs.readFileSync(path.join(root, 'report.json'), 'utf8'));
  const row = json.differences.find((d) => d.item === 'height');
  assert.deepEqual(row.shot, {
    reference: path.join(shotsDir, 'desktop-home-0-hero-ref.png'),
    build: path.join(shotsDir, 'desktop-home-0-hero-build.png'),
    pair,
  });

  const without = await withLog(() =>
    spacingCheck(root, ['--reference', 'http://example.test', '--json', 'plain.json'], {
      loadPlaywright: async () => fakePlaywright(sides),
    }),
  );
  assert.equal(without.code, 1);
  assert.equal(without.text.includes('-pair.jpg'), false);
  const plain = JSON.parse(fs.readFileSync(path.join(root, 'plain.json'), 'utf8'));
  assert.equal(plain.differences.find((d) => d.item === 'height').shot, undefined);
});

test('--shots requests one crop per matched section per viewport plus the three header widths, and none without --shots', async () => {
  const root = site();
  const sides = matchingSides();
  const shots = { calls: [], hidden: [] };
  const shotsDir = path.join(root, 'shots');
  const code = await spacingCheck(
    root,
    ['--reference', 'http://example.test', '--shots', shotsDir],
    { loadPlaywright: async () => fakePlaywright({ ...sides, shots }) },
  );
  assert.equal(code, 0);
  const crops = shots.calls.filter((c) => c.clip && String(c.path).endsWith('.png'));
  const sectionCrops = crops.filter((c) => !path.basename(c.path).startsWith('header-'));
  const headerCrops = crops.filter((c) => path.basename(c.path).startsWith('header-'));
  assert.equal(sectionCrops.length, 4);
  assert.equal(headerCrops.length, 6);
  assert.deepEqual(headerCrops.map((c) => path.basename(c.path)).sort(), [
    'header-1024-build.png',
    'header-1024-ref.png',
    'header-1280-build.png',
    'header-1280-ref.png',
    'header-1440-build.png',
    'header-1440-ref.png',
  ]);

  const none = { calls: [], hidden: [] };
  const plain = await spacingCheck(root, ['--reference', 'http://example.test'], {
    loadPlaywright: async () => fakePlaywright({ ...sides, shots: none }),
  });
  assert.equal(plain, 0);
  assert.equal(none.calls.length, 0);
});

const BUILD_SELECTORS = {
  sections: '[data-router-view] > section.sec',
  footerSections: 'footer.site-footer section.sec',
  widgets: ':scope > .wgt',
  items: '[data-list-item]',
  buttons: '.btn, button',
};
const SQS_BUTTONS = 'a.sqs-block-button-element, a.btn, button.btn, .list-item-content__button';
const MEASURE_DEFAULTS = { buildSelectors: BUILD_SELECTORS, sqsButtons: SQS_BUTTONS };

function pngWithSize(width, height) {
  const buf = Buffer.from(PNG);
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

function pngSize(buf) {
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function parseBox(el) {
  const raw = el.getAttribute?.('data-box');
  if (!raw) return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
  const [left, top, width, height] = raw.split(',').map(Number);
  return { left, top, width, height, right: left + width, bottom: top + height };
}

function applyLayout(document, window, viewport) {
  const styles = new Map();
  for (const el of document.querySelectorAll('*')) {
    const b = parseBox(el);
    el.getBoundingClientRect = () => ({
      x: b.left,
      y: b.top,
      left: b.left,
      top: b.top,
      right: b.right,
      bottom: b.bottom,
      width: b.width,
      height: b.height,
      toJSON() {
        return this;
      },
    });
    el.getClientRects = () => {
      const r = el.getBoundingClientRect();
      return r.width > 0 || r.height > 0 ? [r] : [];
    };
    styles.set(el, {
      display: el.getAttribute('data-display') || (el.hidden ? 'none' : 'block'),
      visibility: el.getAttribute('data-visibility') || 'visible',
      opacity: el.getAttribute('data-opacity') || '1',
      cell: el.getAttribute('data-cell') || '10px',
    });
  }
  window.getComputedStyle = (el) => {
    const spec = styles.get(el) || {};
    return {
      display: spec.display || 'block',
      visibility: spec.visibility || 'visible',
      opacity: spec.opacity || '1',
      getPropertyValue: (name) => (name === '--cell' ? spec.cell || '10px' : ''),
    };
  };
  const height = Math.max(
    viewport.height,
    ...[...document.querySelectorAll('[data-box]')].map((el) => parseBox(el).bottom),
    1,
  );
  Object.defineProperty(document.body, 'scrollHeight', { configurable: true, get: () => height });
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    configurable: true,
    get: () => height,
  });
  window.innerWidth = viewport.width;
  window.innerHeight = viewport.height;
  window.scrollX = 0;
  window.scrollY = 0;
  window.pageXOffset = 0;
  window.pageYOffset = 0;
  window.scrollTo = (xOrOpts, y) => {
    const top = typeof xOrOpts === 'object' ? xOrOpts.top : y;
    window.scrollY = top || 0;
    window.pageYOffset = window.scrollY;
    window.__scrolls = window.__scrolls || [];
    window.__scrolls.push(typeof xOrOpts === 'object' ? { ...xOrOpts } : { top: y, left: xOrOpts });
    window.__onScroll?.(window.scrollY);
  };
  window.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 16);
  window.MutationObserver = window.MutationObserver || globalThis.MutationObserver;
  document.fonts = { ready: Promise.resolve() };
  document.getAnimations = () => window.__animations || [];
  document.timeline = {};
  Object.defineProperty(document, 'images', {
    configurable: true,
    get: () => [...document.querySelectorAll('img')],
  });
  for (const img of document.querySelectorAll('img')) {
    img.complete = img.getAttribute('data-complete') !== 'false';
    img.decode = async () => {
      if (img.getAttribute('data-decode') === 'fail') throw new Error('decode failed');
    };
    const src = img.getAttribute('src') || '';
    if (src.startsWith('data:image/png;base64,')) {
      const buf = Buffer.from(src.slice('data:image/png;base64,'.length), 'base64');
      const size = pngSize(buf);
      Object.defineProperty(img, 'naturalWidth', { configurable: true, get: () => size.width });
      Object.defineProperty(img, 'naturalHeight', { configurable: true, get: () => size.height });
    }
  }
  const pair = document.getElementById('pair');
  if (pair) {
    Object.defineProperty(pair, 'scrollWidth', {
      configurable: true,
      get: () => {
        const w = parseFloat(pair.style.width) || 0;
        return w || 0;
      },
    });
    Object.defineProperty(pair, 'scrollHeight', {
      configurable: true,
      get: () => {
        const imgs = [...pair.querySelectorAll('img')];
        return Math.max(1, ...imgs.map((img) => img.naturalHeight || 1));
      },
    });
  }
}

const BROWSER_CALLS = new Set([
  'evaluate',
  'waitForFunction',
  '$eval',
  '$$eval',
  'evaluateHandle',
  'addInitScript',
]);

const PERMITTED = new Set([
  ...Object.keys(globals.browser),
  ...Object.keys(globals.es2024 || globals.es2021 || {}),
  'document',
  'window',
  'undefined',
  'NaN',
  'Infinity',
  'arguments',
]);

function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  fn(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, fn));
    else if (value && typeof value === 'object' && value.type) walk(value, fn);
  }
}

function functionSource(node, text) {
  return text.slice(node.range[0], node.range[1]);
}

function findNamedFunction(ast, name) {
  let found = null;
  walk(ast, (node) => {
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
  });
  return found;
}

function recognizableFunction(arg, ast, text) {
  if (!arg) return null;
  if (arg.type === 'FunctionExpression' || arg.type === 'ArrowFunctionExpression')
    return functionSource(arg, text);
  if (arg.type === 'Identifier') {
    const decl = findNamedFunction(ast, arg.name);
    return decl ? functionSource(decl, text) : null;
  }
  return null;
}

function freeIdentifiers(fnSource) {
  const ast = parse(`(${fnSource})`, {
    ecmaVersion: 'latest',
    sourceType: 'script',
    range: true,
  });
  const scopeManager = eslintScope.analyze(ast, { ecmaVersion: 2022, sourceType: 'script' });
  return [...new Set(scopeManager.globalScope.through.map((r) => r.identifier.name))];
}

function tokens(src) {
  return [...String(src).matchAll(/['"`]([^'"`]+)['"`]/g)]
    .map((m) => m[1])
    .filter((t) => t.length >= 3);
}

function wasExercised(callSrc, exercised) {
  const toks = tokens(callSrc);
  if (toks.length)
    return exercised.some((src) =>
      toks.every((t) => src.includes(t) || src.includes(t.replace(/'/g, '"'))),
    );
  const ids = [...String(callSrc).matchAll(/\b([A-Za-z_][A-Za-z0-9_]{6,})\b/g)].map((m) => m[1]);
  return ids.length ? exercised.some((src) => ids.every((id) => src.includes(id))) : false;
}

function assertSelfContained(fnSource) {
  const free = freeIdentifiers(fnSource).filter((name) => !PERMITTED.has(name));
  if (free.length) throw new Error(`dependent identifiers: ${free.join(', ')}`);
}

function browserCallsIn(file) {
  const text = fs.readFileSync(file, 'utf8');
  const ast = parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true, loc: true });
  const calls = [];
  walk(ast, (node) => {
    if (node.type !== 'CallExpression' || node.callee.type !== 'MemberExpression') return;
    const name = node.callee.property.name || node.callee.property.value;
    if (!BROWSER_CALLS.has(name)) return;
    const source = recognizableFunction(node.arguments[0], ast, text);
    calls.push({ name, source, loc: node.loc });
  });
  return { text, calls };
}

function vmPlaywright(spec) {
  const exercised = [];
  const visited = [];
  const shots = spec.shots || { calls: [], hidden: [] };
  const makePage = () => {
    let current = null;
    let viewport = { width: 1280, height: 720 };
    const page = {
      async goto(url) {
        visited.push(url);
        const entry = spec.pages[url] || spec.fallback;
        if (!entry) return { ok: () => false, status: () => 404 };
        if (entry.status && entry.status !== 200)
          return { ok: () => false, status: () => entry.status };
        const parsed = parseHTML(entry.html);
        parsed.window.__onScroll = undefined;
        parsed.window.__animations = undefined;
        current = {
          document: parsed.document,
          window: parsed.window,
          html: entry.html,
          hooks: entry,
          fakeTimers: Boolean(spec.fakeTimers),
        };
        applyLayout(current.document, current.window, viewport);
        entry.onReady?.(current);
        return { ok: () => true, status: () => 200 };
      },
      async setViewportSize(size) {
        viewport = { ...size };
        if (current) applyLayout(current.document, current.window, viewport);
      },
      async close() {},
      async setContent(html) {
        const parsed = parseHTML(html);
        current = {
          document: parsed.document,
          window: parsed.window,
          html,
          hooks: {},
          fakeTimers: Boolean(spec.fakeTimers),
        };
        applyLayout(current.document, current.window, viewport);
        spec.onPair?.(current);
      },
      async waitForFunction(fn, arg) {
        return runInBrowser(fn, arg, current, exercised);
      },
      async evaluate(fn, arg) {
        if (spec.failEvaluate?.(fn, arg, current))
          throw new Error(spec.failEvaluate(fn, arg, current));
        return runInBrowser(fn, arg, current, exercised);
      },
      async screenshot(opts = {}) {
        shots.calls.push({ ...opts, viewport: { ...viewport } });
        if (spec.failScreenshot?.(opts, viewport, current))
          throw new Error(spec.failScreenshot(opts, viewport, current));
        if (opts.path) {
          const width = Math.round(
            viewport.width === 390 ? 390 : opts.clip?.width || viewport.width,
          );
          const height = Math.round(opts.clip?.height || viewport.height);
          fs.writeFileSync(
            opts.path,
            opts.type === 'jpeg' ? Buffer.from('jpeg') : pngWithSize(width, height),
          );
        }
      },
    };
    return page;
  };
  return {
    exercised,
    visited,
    shots,
    chromium: {
      async launch() {
        if (spec.failLaunch) throw new Error('launch failed');
        return {
          async newContext() {
            return { newPage: async () => makePage() };
          },
          async newPage() {
            return makePage();
          },
          async close() {},
        };
      },
    },
  };
}

async function runInBrowser(fn, arg, current, exercised) {
  const source = Function.prototype.toString.call(fn);
  exercised.push(source);
  assertSelfContained(source);
  const cloned = arg === undefined ? undefined : structuredClone(arg);
  const { document, window } = current;
  let now = 0;
  const schedule = current.fakeTimers
    ? setTimeout
    : (fn, ms, ...args) => {
        const delay = Number(ms) || 0;
        if (delay >= 10000) return setTimeout(fn, delay, ...args);
        now += delay;
        return setTimeout(fn, 0, ...args);
      };
  const clock = current.fakeTimers ? Date : { now: () => now };
  window.requestAnimationFrame = (cb) => schedule(() => cb(clock.now()), 16);
  const sandbox = {
    document,
    window,
    MutationObserver: window.MutationObserver,
    requestAnimationFrame: (cb) => window.requestAnimationFrame(cb),
    setTimeout: schedule,
    clearTimeout,
    Date: clock,
    console,
  };
  const context = vm.createContext(sandbox);
  const rebuilt = vm.runInContext(`(${source})`, context);
  return cloned === undefined ? rebuilt() : rebuilt(cloned);
}

function buildHtml({ extra = '', opacity } = {}) {
  return `<!doctype html><html><body>
    <header data-header data-box="0,0,1440,60"></header>
    <main data-router-view>
      <section class="sec" id="hero" data-box="0,60,1440,200" data-cell="10px">
        <div class="wgt" data-box="20,100,100,40"${opacity != null ? ` data-opacity="${opacity}"` : ''}></div>
      </section>
      ${extra}
    </main>
    <footer class="site-footer">
      <section class="sec" id="sec-foot" data-box="0,260,1440,80" data-cell="10px">
        <div class="wgt" data-box="20,270,80,20"></div>
      </section>
    </footer>
  </body></html>`;
}

function genericHtml() {
  return `<!doctype html><html><body>
    <header data-box="0,0,1440,60"></header>
    <main>
      <section id="hero" data-box="0,60,1440,200" data-cell="10px">
        <div data-box="20,100,100,40"></div>
      </section>
    </main>
    <footer>
      <section data-box="0,260,1440,80" data-cell="10px">
        <div data-box="20,270,80,20"></div>
      </section>
    </footer>
  </body></html>`;
}

function sqsHtml() {
  return `<!doctype html><html><body>
    <header data-box="0,0,1440,60"></header>
    <main>
      <section class="page-section" id="hero" data-box="0,60,1440,200" data-cell="10px">
        <div class="fe-block" data-box="20,100,100,40"></div>
      </section>
    </main>
    <footer>
      <section class="page-section" data-box="0,260,1440,80" data-cell="10px">
        <div class="sqs-block" data-box="20,270,80,20"></div>
      </section>
    </footer>
  </body></html>`;
}

function sitePages(referenceHtml) {
  return {
    'http://example.test/': { html: referenceHtml },
    'http://localhost:4173/': { html: buildHtml() },
  };
}

function routesSite(routes) {
  const root = tempDir('spacing-check-');
  fs.mkdirSync(path.join(root, 'content'));
  fs.writeFileSync(
    path.join(root, 'content', 'routes.json'),
    JSON.stringify({ version: 1, routes }),
  );
  return root;
}

test('guard: fake browser runs self-contained callbacks for Squarespace, generic, shots, hide and headers', async () => {
  const root = site();
  fs.writeFileSync(
    path.join(root, 'map.json'),
    JSON.stringify({ hide: { reference: ['.cookie'], build: ['#banner'] } }),
  );
  const shotsDir = path.join(root, 'shots');
  for (const referenceHtml of [sqsHtml(), genericHtml()]) {
    const fake = vmPlaywright({
      pages: {
        ...sitePages(referenceHtml),
        'http://example.test/': {
          html: referenceHtml.replace(
            '</body>',
            '<div class="cookie" data-box="0,0,10,10"></div></body>',
          ),
        },
        'http://localhost:4173/': {
          html: buildHtml().replace(
            '</body>',
            '<div id="banner" data-box="0,0,10,10"></div></body>',
          ),
        },
      },
    });
    const { code, text } = await withLog(() =>
      spacingCheck(
        root,
        [
          '--reference',
          'http://example.test',
          '--map',
          'map.json',
          '--shots',
          shotsDir,
          '--full-page',
          '--header-widths',
          '1100,900',
          '--json',
          'guard.json',
        ],
        { loadPlaywright: async () => fake },
      ),
    );
    assert.equal(code, 0, text);
    const json = JSON.parse(fs.readFileSync(path.join(root, 'guard.json'), 'utf8'));
    assert.equal(json.summary[0].top.reference, 40);
    assert.equal(json.summary[0].top.build, 40);
    assert.equal(json.summary[0].bottom.build, 120);
    assert.equal(json.headers.length, 2);
    assert.equal(json.headers[0].width, 1100);
    const pair = fake.shots.calls.find((c) => String(c.path).includes('desktop-home-0-hero-pair'));
    assert.ok(pair);
  }

  const { calls } = browserCallsIn(MODULE);
  assert.ok(calls.length);
  const fake = vmPlaywright({
    pages: {
      'http://example.test/': {
        html: genericHtml().replace(
          '</body>',
          '<div class="cookie" data-box="0,0,10,10"></div></body>',
        ),
      },
      'http://localhost:4173/': {
        html: buildHtml().replace('</body>', '<div id="banner" data-box="0,0,10,10"></div></body>'),
      },
    },
  });
  await spacingCheck(
    root,
    [
      '--reference',
      'http://example.test',
      '--map',
      'map.json',
      '--shots',
      shotsDir,
      '--full-page',
      '--header-widths',
      '1440',
    ],
    { loadPlaywright: async () => fake },
  );
  const exercised = fake.exercised;
  for (const call of calls) {
    assert.ok(call.source, `unrecognizable ${call.name} at ${call.loc.start.line}`);
    assert.ok(
      wasExercised(call.source, exercised),
      `not exercised: ${call.name} line ${call.loc.start.line}`,
    );
    assertSelfContained(call.source);
  }
  const { measureDocument } = await import('../../src/cli/spacing-check.mjs');
  assertSelfContained(measureDocument.toString());
  assert.throws(
    () => assertSelfContained('function bad() { return hidden; }'),
    /dependent identifiers/,
  );
});

test('without --map, /404/ is skipped and never visited', async () => {
  const root = routesSite({ '/': 'pag-home', '/404/': 'pag-404' });
  const fake = vmPlaywright({
    pages: {
      ...sitePages(genericHtml()),
      'http://example.test/404/': { html: genericHtml() },
      'http://localhost:4173/404/': { html: buildHtml() },
    },
  });
  const { code, text } = await withLog(() =>
    spacingCheck(root, ['--reference', 'http://example.test', '--json', 'skip.json'], {
      loadPlaywright: async () => fake,
    }),
  );
  assert.equal(code, 0, text);
  assert.match(text, /skipped 404 route: \/404\//);
  assert.equal(
    fake.visited.some((url) => url.includes('/404/')),
    false,
  );
  const json = JSON.parse(fs.readFileSync(path.join(root, 'skip.json'), 'utf8'));
  assert.ok(json.skipped.includes('/404/'));
});

test('a 404 records one error and later pages, phone and headers still run', async () => {
  const root = routesSite({ '/': 'pag-home', '/about/': 'pag-about', '/contact/': 'pag-contact' });
  const fake = vmPlaywright({
    pages: {
      'http://example.test/': { html: genericHtml() },
      'http://localhost:4173/': { html: buildHtml() },
      'http://example.test/about/': { html: genericHtml(), status: 404 },
      'http://localhost:4173/about/': { html: buildHtml() },
      'http://example.test/contact/': { html: genericHtml() },
      'http://localhost:4173/contact/': { html: buildHtml() },
    },
  });
  const { code, text } = await withLog(() =>
    spacingCheck(
      root,
      ['--reference', 'http://example.test', '--header-widths', '1100', '--json', 'err.json'],
      { loadPlaywright: async () => fake },
    ),
  );
  assert.equal(code, 2);
  assert.match(text, /failed \/about\/ desktop reference:/);
  assert.ok(fake.visited.some((url) => url.includes('/contact/')));
  const json = JSON.parse(fs.readFileSync(path.join(root, 'err.json'), 'utf8'));
  assert.ok(json.errors.length >= 1);
  assert.equal(json.errors[0].page, '/about/');
  assert.equal(json.errors[0].viewport, 'desktop');
  assert.equal(json.errors[0].side, 'reference');
  assert.ok(json.summary.some((s) => s.page === '/contact/' && s.viewport === 'phone'));
  assert.equal(json.headers[0].width, 1100);
});

test('a missing-sections page records one error and continues', async () => {
  const root = routesSite({ '/': 'pag-home', '/about/': 'pag-about' });
  const fake = vmPlaywright({
    pages: {
      'http://example.test/': {
        html: '<html><body><header data-header data-box="0,0,10,10"></header></body></html>',
      },
      'http://localhost:4173/': { html: buildHtml() },
      'http://example.test/about/': { html: genericHtml() },
      'http://localhost:4173/about/': { html: buildHtml() },
    },
  });
  const { code } = await withLog(() =>
    spacingCheck(root, ['--reference', 'http://example.test', '--json', 'miss.json'], {
      loadPlaywright: async () => fake,
    }),
  );
  assert.equal(code, 2);
  const json = JSON.parse(fs.readFileSync(path.join(root, 'miss.json'), 'utf8'));
  assert.equal(json.errors.length, 2);
  assert.ok(json.summary.some((s) => s.page === '/about/'));
});

test('a screenshot failure keeps measurements and continues', async () => {
  const root = routesSite({ '/': 'pag-home', '/about/': 'pag-about' });
  const shotsDir = path.join(root, 'shots');
  const fake = vmPlaywright({
    pages: {
      'http://example.test/': { html: genericHtml() },
      'http://localhost:4173/': { html: buildHtml() },
      'http://example.test/about/': { html: genericHtml() },
      'http://localhost:4173/about/': { html: buildHtml() },
    },
    failScreenshot: (opts, viewport) =>
      viewport.width === 1440 && String(opts.path || '').includes('desktop-home')
        ? 'shot failed'
        : '',
  });
  const { code, text } = await withLog(() =>
    spacingCheck(
      root,
      ['--reference', 'http://example.test', '--shots', shotsDir, '--json', 'shot.json'],
      { loadPlaywright: async () => fake },
    ),
  );
  assert.equal(code, 2);
  assert.match(text, /failed \/ desktop/);
  const json = JSON.parse(fs.readFileSync(path.join(root, 'shot.json'), 'utf8'));
  assert.ok(json.summary.some((s) => s.page === '/' && s.viewport === 'desktop'));
  assert.ok(json.summary.some((s) => s.page === '/about/' && s.viewport === 'phone'));
  assert.ok(json.headers.length);
});

test('a header failure is isolated per width', async () => {
  const root = site();
  const fake = vmPlaywright({
    pages: sitePages(genericHtml()),
    failEvaluate: (fn, _arg, current) => {
      const src = Function.prototype.toString.call(fn);
      if (src.includes('data-header') && current?.window.innerWidth === 1280) return 'no header';
      return '';
    },
  });
  const { code } = await withLog(() =>
    spacingCheck(
      root,
      [
        '--reference',
        'http://example.test',
        '--header-widths',
        '1440,1280,1024',
        '--json',
        'head.json',
      ],
      { loadPlaywright: async () => fake },
    ),
  );
  assert.equal(code, 2);
  const json = JSON.parse(fs.readFileSync(path.join(root, 'head.json'), 'utf8'));
  assert.equal(json.errors.length, 1);
  assert.equal(json.errors[0].viewport, '1280');
  assert.deepEqual(
    json.headers.map((h) => h.width),
    [1440, 1024],
  );
});

async function withFakeTimers(fn) {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  try {
    return await fn();
  } finally {
    mock.timers.reset();
  }
}

async function runWithTicks(promise) {
  let done = false;
  let value;
  let error;
  promise.then(
    (v) => {
      done = true;
      value = v;
    },
    (e) => {
      done = true;
      error = e;
    },
  );
  for (let i = 0; i < 2000 && !done; i++) {
    await Promise.resolve();
    await Promise.resolve();
    mock.timers.tick(25);
  }
  if (!done) throw new Error('fake timers did not finish the run');
  if (error) throw error;
  return value;
}

function expandedHtml({ build = false } = {}) {
  const header = build
    ? '<header data-header data-box="0,0,1440,80"></header>'
    : '<header data-box="0,0,1440,80"></header>';
  const heroOpen = build
    ? '<section class="sec" id="hero" data-box="0,80,1440,220" data-cell="10px">'
    : '<section id="hero" data-box="0,80,1440,220" data-cell="10px">';
  const widget = build
    ? '<div class="wgt" data-box="20,130,100,40"></div>'
    : '<div data-box="20,130,100,40"></div>';
  const footOpen = build
    ? '<section class="sec" id="sec-foot" data-box="0,320,1440,80" data-cell="10px">'
    : '<section data-box="0,320,1440,80" data-cell="10px">';
  const footWidget = build
    ? '<div class="wgt" data-box="20,330,80,20"></div>'
    : '<div data-box="20,330,80,20"></div>';
  const mainOpen = build ? '<main data-router-view>' : '<main>';
  const footerOpen = build ? '<footer class="site-footer">' : '<footer>';
  return `<!doctype html><html><body>
    ${header}
    ${mainOpen}
      ${heroOpen}
        ${widget}
      </section>
    </main>
    ${footerOpen}
      ${footOpen}
        ${footWidget}
      </section>
    </footer>
    <div id="spacer" data-box="0,0,10,2500"></div>
  </body></html>`;
}

test('settling waits for a delayed expand after returning to the top, including a second scroll pass', async () => {
  await withFakeTimers(async () => {
    const root = site();
    const fake = vmPlaywright({
      fakeTimers: true,
      pages: {
        'http://example.test/': {
          html: expandedHtml(),
          onReady(current) {
            const { document, window } = current;
            const header = document.querySelector('header');
            const hero = document.getElementById('hero');
            const widget = hero.querySelector('div');
            const footer = document.querySelector('footer section');
            const footWidget = footer.querySelector('div');
            const spacer = document.getElementById('spacer');
            let scanned = false;
            let topReturns = 0;
            let expandTimer = null;
            const layout = () =>
              applyLayout(document, window, {
                width: window.innerWidth,
                height: window.innerHeight,
              });
            const shrink = () => {
              header.setAttribute('data-box', '0,0,1440,60');
              hero.setAttribute('data-box', '0,60,1440,200');
              widget.setAttribute('data-box', '20,110,100,40');
              footer.setAttribute('data-box', '0,300,1440,80');
              footWidget.setAttribute('data-box', '20,310,80,20');
              layout();
            };
            const expand = () => {
              header.setAttribute('data-box', '0,0,1440,80');
              hero.setAttribute('data-box', '0,80,1440,220');
              widget.setAttribute('data-box', '20,130,100,40');
              footer.setAttribute('data-box', '0,320,1440,80');
              footWidget.setAttribute('data-box', '20,330,80,20');
              layout();
            };
            window.__onScroll = (y) => {
              if (y > 0) {
                scanned = true;
                if (expandTimer) {
                  clearTimeout(expandTimer);
                  expandTimer = null;
                }
                shrink();
                return;
              }
              if (!scanned) return;
              topReturns += 1;
              if (expandTimer) clearTimeout(expandTimer);
              expandTimer = setTimeout(() => {
                expandTimer = null;
                if ((window.scrollY || 0) === 0) expand();
              }, 800);
              if (topReturns === 1) {
                setTimeout(() => {
                  spacer.setAttribute('data-box', '0,0,10,3200');
                  layout();
                }, 20);
              }
            };
          },
        },
        'http://localhost:4173/': { html: expandedHtml({ build: true }) },
      },
    });
    const { code, text } = await withLog(() =>
      runWithTicks(
        spacingCheck(root, ['--reference', 'http://example.test', '--json', 'expand.json'], {
          loadPlaywright: async () => fake,
        }),
      ),
    );
    const json = JSON.parse(fs.readFileSync(path.join(root, 'expand.json'), 'utf8'));
    assert.equal(code, 0, text);
    assert.equal(
      json.differences.some((d) => d.item === 'height'),
      false,
    );
    assert.ok(json.summary.length);
    assert.equal(json.summary[0].top.reference, 50);
    assert.equal(json.summary[0].top.build, 50);
  });
});

function trackTopPasses(window) {
  const state = { leftTop: false, secondPass: false, scrolls: [] };
  const previous = window.__onScroll;
  window.__onScroll = (y) => {
    state.scrolls.push(y);
    if (y > 0) {
      if (state.leftTop) state.secondPass = true;
    } else if (state.scrolls.some((n) => n > 0)) {
      state.leftTop = true;
    }
    previous?.(y);
  };
  return state;
}

test('a header that shrinks on scroll and re-expands after the return is measured expanded without a second pass', async () => {
  await withFakeTimers(async () => {
    const root = site();
    const passes = { reference: null };
    const fake = vmPlaywright({
      fakeTimers: true,
      pages: {
        'http://example.test/': {
          html: expandedHtml(),
          onReady(current) {
            const { document, window } = current;
            const header = document.querySelector('header');
            const hero = document.getElementById('hero');
            const widget = hero.querySelector('div');
            const footer = document.querySelector('footer section');
            const footWidget = footer.querySelector('div');
            let scanned = false;
            let expandTimer = null;
            const layout = () =>
              applyLayout(document, window, {
                width: window.innerWidth,
                height: window.innerHeight,
              });
            const shrink = () => {
              header.setAttribute('data-box', '0,0,1440,60');
              hero.setAttribute('data-box', '0,60,1440,200');
              widget.setAttribute('data-box', '20,110,100,40');
              footer.setAttribute('data-box', '0,300,1440,80');
              footWidget.setAttribute('data-box', '20,310,80,20');
              layout();
            };
            const expand = () => {
              header.setAttribute('data-box', '0,0,1440,80');
              hero.setAttribute('data-box', '0,80,1440,220');
              widget.setAttribute('data-box', '20,130,100,40');
              footer.setAttribute('data-box', '0,320,1440,80');
              footWidget.setAttribute('data-box', '20,330,80,20');
              layout();
            };
            window.__onScroll = (y) => {
              if (y > 0) {
                scanned = true;
                if (expandTimer) {
                  clearTimeout(expandTimer);
                  expandTimer = null;
                }
                shrink();
                return;
              }
              if (!scanned) return;
              if (expandTimer) clearTimeout(expandTimer);
              expandTimer = setTimeout(() => {
                expandTimer = null;
                if ((window.scrollY || 0) === 0) expand();
              }, 800);
            };
            passes.reference = trackTopPasses(window);
          },
        },
        'http://localhost:4173/': { html: expandedHtml({ build: true }) },
      },
    });
    const { code, text } = await withLog(() =>
      runWithTicks(
        spacingCheck(root, ['--reference', 'http://example.test', '--json', 'header-expand.json'], {
          loadPlaywright: async () => fake,
        }),
      ),
    );
    const json = JSON.parse(fs.readFileSync(path.join(root, 'header-expand.json'), 'utf8'));
    assert.equal(code, 0, text);
    assert.equal(
      json.differences.some((d) => d.item === 'height'),
      false,
    );
    assert.equal(json.summary[0].top.reference, 50);
    assert.equal(json.summary[0].top.build, 50);
    assert.equal(passes.reference.secondPass, false);
  });
});

test('first section padding that changes on scroll is measured restored without a second pass', async () => {
  await withFakeTimers(async () => {
    const root = site();
    const passes = { reference: null };
    const fake = vmPlaywright({
      fakeTimers: true,
      pages: {
        'http://example.test/': {
          html: expandedHtml(),
          onReady(current) {
            const { document, window } = current;
            const hero = document.getElementById('hero');
            const widget = hero.querySelector('div');
            const footer = document.querySelector('footer section');
            const footWidget = footer.querySelector('div');
            let scanned = false;
            let restoreTimer = null;
            const layout = () =>
              applyLayout(document, window, {
                width: window.innerWidth,
                height: window.innerHeight,
              });
            const growPad = () => {
              hero.setAttribute('data-box', '0,80,1440,280');
              widget.setAttribute('data-box', '20,180,100,40');
              footer.setAttribute('data-box', '0,380,1440,80');
              footWidget.setAttribute('data-box', '20,390,80,20');
              layout();
            };
            const restorePad = () => {
              hero.setAttribute('data-box', '0,80,1440,220');
              widget.setAttribute('data-box', '20,130,100,40');
              footer.setAttribute('data-box', '0,320,1440,80');
              footWidget.setAttribute('data-box', '20,330,80,20');
              layout();
            };
            window.__onScroll = (y) => {
              if (y > 0) {
                scanned = true;
                if (restoreTimer) {
                  clearTimeout(restoreTimer);
                  restoreTimer = null;
                }
                growPad();
                return;
              }
              if (!scanned) return;
              if (restoreTimer) clearTimeout(restoreTimer);
              restoreTimer = setTimeout(() => {
                restoreTimer = null;
                if ((window.scrollY || 0) === 0) restorePad();
              }, 800);
            };
            passes.reference = trackTopPasses(window);
          },
        },
        'http://localhost:4173/': { html: expandedHtml({ build: true }) },
      },
    });
    const { code, text } = await withLog(() =>
      runWithTicks(
        spacingCheck(root, ['--reference', 'http://example.test', '--json', 'pad-restore.json'], {
          loadPlaywright: async () => fake,
        }),
      ),
    );
    const json = JSON.parse(fs.readFileSync(path.join(root, 'pad-restore.json'), 'utf8'));
    assert.equal(code, 0, text);
    assert.equal(
      json.differences.some((d) => d.item === 'height' || d.item === 'top'),
      false,
    );
    assert.equal(json.summary[0].top.reference, 50);
    assert.equal(json.summary[0].top.build, 50);
    assert.equal(passes.reference.secondPass, false);
  });
});

function belowFoldHtml({ build = false } = {}) {
  const header = build
    ? '<header data-header data-box="0,0,1440,60"></header>'
    : '<header data-box="0,0,1440,60"></header>';
  const mainOpen = build ? '<main data-router-view>' : '<main>';
  const heroOpen = build
    ? '<section class="sec" id="hero" data-box="0,60,1440,200" data-cell="10px">'
    : '<section id="hero" data-box="0,60,1440,200" data-cell="10px">';
  const belowOpen = build
    ? '<section class="sec" id="below" data-box="0,1000,1440,160" data-cell="10px">'
    : '<section id="below" data-box="0,1000,1440,160" data-cell="10px">';
  const widget = (box) =>
    build ? `<div class="wgt" data-box="${box}"></div>` : `<div data-box="${box}"></div>`;
  const footerOpen = build ? '<footer class="site-footer">' : '<footer>';
  const footOpen = build
    ? '<section class="sec" id="foot" data-box="0,1200,1440,80" data-cell="10px">'
    : '<section id="foot" data-box="0,1200,1440,80" data-cell="10px">';
  return `<!doctype html><html><body>
    ${header}
    ${mainOpen}
      ${heroOpen}
        ${widget('20,100,100,40')}
      </section>
      ${belowOpen}
        ${widget('20,1020,100,40')}
      </section>
    </main>
    ${footerOpen}
      ${footOpen}
        ${widget('20,1210,80,20')}
      </section>
    </footer>
    <img id="lazy" src="http://example.test/below-lazy.jpg" loading="lazy" data-complete="false" data-box="20,1450,200,80">
  </body></html>`;
}

function shiftBelowFold(current, state) {
  const { document, window } = current;
  const below = document.getElementById('below');
  const belowWidget = below.querySelector('div');
  const footer = document.getElementById('foot');
  const footWidget = footer.querySelector('div');
  const lazy = document.getElementById('lazy');
  let shifted = false;
  window.__onScroll = (y) => {
    if (y <= 0 || shifted) return;
    shifted = true;
    state.shifted = true;
    state.footerTop = 1200.6;
    state.lazyHeight = 140;
    below.setAttribute('data-box', '0,1000.6,1440,160');
    belowWidget.setAttribute('data-box', '20,1020.6,100,40');
    footer.setAttribute('data-box', '0,1200.6,1440,80');
    footWidget.setAttribute('data-box', '20,1210.6,80,20');
    lazy.setAttribute('data-complete', 'true');
    lazy.setAttribute('data-box', '20,1450.6,200,140');
    applyLayout(document, window, {
      width: window.innerWidth,
      height: window.innerHeight,
    });
    lazy.complete = true;
    lazy.dispatchEvent(new window.Event('load'));
  };
}

test('layout below the fold that changes permanently after the baseline still settles', async () => {
  await withFakeTimers(async () => {
    const root = site();
    const state = { shifted: false, footerTop: 1200, lazyHeight: 80 };
    const fake = vmPlaywright({
      fakeTimers: true,
      pages: {
        'http://example.test/': {
          html: belowFoldHtml(),
          onReady(current) {
            shiftBelowFold(current, state);
          },
        },
        'http://localhost:4173/': {
          html: belowFoldHtml({ build: true }),
          onReady(current) {
            shiftBelowFold(current, state);
          },
        },
      },
    });
    const { code, text } = await withLog(() =>
      runWithTicks(
        spacingCheck(root, ['--reference', 'http://example.test', '--json', 'below-fold.json'], {
          loadPlaywright: async () => fake,
        }),
      ),
    );
    const json = JSON.parse(fs.readFileSync(path.join(root, 'below-fold.json'), 'utf8'));
    assert.equal(code, 0, text);
    assert.equal(state.shifted, true);
    assert.equal(state.footerTop, 1200.6);
    assert.equal(state.lazyHeight, 140);
    assert.equal(text.includes('settling timeout'), false);
    assert.equal(text.includes('top layout restore'), false);
    assert.equal(
      json.warnings.some(
        (w) =>
          String(w.warning).includes('settling timeout') ||
          String(w.warning).includes('top layout restore'),
      ),
      false,
    );
    assert.ok(json.summary.length);
  });
});

test('settling waits for below-the-fold layout that is still moving after the return to the top', async () => {
  await withFakeTimers(async () => {
    const root = site();
    const state = { moving: false, stopped: false, height: 160 };
    const withoutLazy = (html) => html.replace(/<img id="lazy"[^>]*>/, '');
    const settledBuild = withoutLazy(belowFoldHtml({ build: true }))
      .replace('id="below" data-box="0,1000,1440,160"', 'id="below" data-box="0,1000,1440,320"')
      .replace('id="foot" data-box="0,1200,1440,80"', 'id="foot" data-box="0,1360,1440,80"')
      .replace('data-box="20,1210,80,20"', 'data-box="20,1370,80,20"');
    const fake = vmPlaywright({
      fakeTimers: true,
      pages: {
        'http://example.test/': {
          html: withoutLazy(belowFoldHtml()),
          onReady(current) {
            const { document, window } = current;
            const below = document.getElementById('below');
            const footer = document.getElementById('foot');
            const footWidget = footer.querySelector('div');
            state.moving = false;
            state.stopped = false;
            state.height = 160;
            let scanned = false;
            let ticks = 0;
            const layout = () =>
              applyLayout(document, window, {
                width: window.innerWidth,
                height: window.innerHeight,
              });
            const grow = () => {
              if (!state.moving) return;
              ticks += 1;
              state.height = 160 + ticks * 4;
              below.setAttribute('data-box', `0,1000,1440,${state.height}`);
              footer.setAttribute('data-box', `0,${1000 + state.height + 40},1440,80`);
              footWidget.setAttribute('data-box', `20,${1000 + state.height + 50},80,20`);
              layout();
              if (ticks >= 40) {
                state.moving = false;
                state.stopped = true;
                return;
              }
              setTimeout(grow, 40);
            };
            window.__onScroll = (y) => {
              if (y > 0) {
                scanned = true;
                return;
              }
              if (!scanned || state.moving || state.stopped) return;
              state.moving = true;
              setTimeout(grow, 40);
            };
          },
        },
        'http://localhost:4173/': { html: settledBuild },
      },
    });
    const { code, text } = await withLog(() =>
      runWithTicks(
        spacingCheck(root, ['--reference', 'http://example.test', '--json', 'below-moving.json'], {
          loadPlaywright: async () => fake,
        }),
      ),
    );
    const json = JSON.parse(fs.readFileSync(path.join(root, 'below-moving.json'), 'utf8'));
    assert.equal(code, 0, text);
    assert.equal(state.stopped, true);
    assert.equal(state.height, 320);
    assert.equal(text.includes('settling timeout'), false);
    assert.equal(text.includes('top layout restore'), false);
    assert.equal(
      json.differences.some((d) => d.item === 'height'),
      false,
    );
    assert.ok(json.summary.some((s) => s.section === 'section 1/1'));
  });
});

test('content appended at the bottom causes a further scroll', async () => {
  await withFakeTimers(async () => {
    const root = site();
    const state = { appended: false, further: false, maxY: 0 };
    const html = genericHtml().replace(
      '<body>',
      '<body><div id="spacer" data-box="0,0,10,2500"></div>',
    );
    const fake = vmPlaywright({
      fakeTimers: true,
      pages: {
        'http://example.test/': {
          html,
          onReady(current) {
            current.window.__onScroll = (y) => {
              const view = current.window.innerHeight || 1;
              const height = Math.max(
                current.document.body.scrollHeight,
                current.document.documentElement.scrollHeight,
              );
              if (!state.appended && y + view >= height - 1) {
                state.appended = true;
                state.maxY = y;
                const extra = current.document.createElement('div');
                extra.setAttribute('data-box', '0,2500,10,800');
                current.document.body.append(extra);
                applyLayout(current.document, current.window, {
                  width: current.window.innerWidth,
                  height: current.window.innerHeight,
                });
                return;
              }
              if (state.appended && y > state.maxY + 1) state.further = true;
            };
          },
        },
        'http://localhost:4173/': { html: buildHtml() },
      },
    });
    const { code, text } = await withLog(() =>
      runWithTicks(
        spacingCheck(root, ['--reference', 'http://example.test', '--json', 'append.json'], {
          loadPlaywright: async () => fake,
        }),
      ),
    );
    assert.equal(code, 0, text);
    assert.equal(state.appended, true);
    assert.equal(state.further, true);
  });
});

test('settling scrolls instantly to the bottom and waits for added content and delayed transitions', async () => {
  await withFakeTimers(async () => {
    const root = site();
    let added = false;
    const html = genericHtml().replace('<body>', '<body><div data-box="0,0,10,2500"></div>');
    const fake = vmPlaywright({
      fakeTimers: true,
      pages: {
        'http://example.test/': {
          html,
          onReady(current) {
            current.window.__onScroll = (y) => {
              if (y > 0 && !added) {
                added = true;
                const extra = current.document.createElement('div');
                extra.setAttribute('data-box', '20,1800,40,40');
                current.document.body.append(extra);
                applyLayout(current.document, current.window, {
                  width: current.window.innerWidth,
                  height: current.window.innerHeight,
                });
              }
            };
            current.window.__animations = [
              {
                playState: 'running',
                effect: { getTiming: () => ({ iterations: 1 }) },
                timeline: current.document.timeline,
                finished: new Promise((resolve) => setTimeout(resolve, 200)),
              },
              {
                playState: 'running',
                effect: { getTiming: () => ({ iterations: Infinity }) },
                timeline: current.document.timeline,
                finished: new Promise(() => {}),
              },
            ];
          },
        },
        'http://localhost:4173/': { html: buildHtml() },
      },
    });
    const { code } = await withLog(() =>
      runWithTicks(
        spacingCheck(root, ['--reference', 'http://example.test', '--json', 'settle.json'], {
          loadPlaywright: async () => fake,
        }),
      ),
    );
    assert.equal(code, 0);
    assert.equal(added, true);
  });
});

test('attribute churn with fixed geometry settles before the cap', async () => {
  await withFakeTimers(async () => {
    const root = site();
    let churning = true;
    const fake = vmPlaywright({
      fakeTimers: true,
      pages: {
        'http://example.test/': {
          html: genericHtml().replace(
            '<section id="hero"',
            '<section id="hero" class="sqsrte-scaled-text-container"',
          ),
          onReady(current) {
            const el = current.document.getElementById('hero');
            const tick = () => {
              if (!churning || !el) return;
              el.classList.toggle('scaled');
              el.setAttribute('style', el.getAttribute('style') === 'x' ? 'y' : 'x');
              setTimeout(tick, 10);
            };
            tick();
          },
        },
        'http://localhost:4173/': { html: buildHtml() },
      },
    });
    const { code, text } = await withLog(() =>
      runWithTicks(
        spacingCheck(root, ['--reference', 'http://example.test', '--json', 'churn.json'], {
          loadPlaywright: async () => fake,
        }),
      ),
    );
    churning = false;
    assert.equal(code, 0, text);
    assert.equal(text.includes('settling timeout'), false);
    const json = JSON.parse(fs.readFileSync(path.join(root, 'churn.json'), 'utf8'));
    assert.equal(
      json.warnings.some((w) => w.warning === 'settling timeout'),
      false,
    );
    assert.ok(json.summary.length);
  });
});

test('geometry that keeps changing hits the cap and reports timedOut', async () => {
  await withFakeTimers(async () => {
    const root = site();
    let moving = true;
    const fake = vmPlaywright({
      fakeTimers: true,
      pages: {
        'http://example.test/': {
          html: genericHtml(),
          onReady(current) {
            const el = current.document.getElementById('hero');
            let n = 0;
            const tick = () => {
              if (!moving || !el) return;
              n += 1;
              el.setAttribute('data-box', `0,60,1440,${200 + n}`);
              applyLayout(current.document, current.window, {
                width: current.window.innerWidth,
                height: current.window.innerHeight,
              });
              setTimeout(tick, 10);
            };
            tick();
          },
        },
        'http://localhost:4173/': { html: buildHtml() },
      },
    });
    const { code, text } = await withLog(() =>
      runWithTicks(
        spacingCheck(root, ['--reference', 'http://example.test', '--json', 'geom.json'], {
          loadPlaywright: async () => fake,
        }),
      ),
    );
    moving = false;
    assert.notEqual(code, 2, text);
    assert.match(text, /warning \/ desktop reference: settling timeout/);
    const json = JSON.parse(fs.readFileSync(path.join(root, 'geom.json'), 'utf8'));
    assert.equal(json.warnings[0].warning, 'settling timeout');
    assert.ok(json.summary.length);
  });
});

test('a display:none lazy image is skipped; a visible image that never loads hits the cap', async () => {
  await withFakeTimers(async () => {
    const hiddenSrc = 'http://example.test/hidden-lazy.jpg';
    const visibleSrc = 'http://example.test/visible.jpg';
    const stuckSrc = 'http://example.test/never-loads.jpg';
    const hiddenPage = genericHtml().replace(
      '</body>',
      `<div data-display="none"><img src="${hiddenSrc}" loading="lazy" data-complete="false" data-box="0,400,200,100"></div>
       <img src="${visibleSrc}" data-box="20,100,80,40"></body>`,
    );
    const stuckPage = genericHtml().replace(
      '</body>',
      `<img src="${stuckSrc}" data-complete="false" data-box="20,100,80,40"></body>`,
    );

    const hiddenRoot = site();
    const hiddenFake = vmPlaywright({
      fakeTimers: true,
      pages: {
        'http://example.test/': { html: hiddenPage },
        'http://localhost:4173/': { html: buildHtml() },
      },
    });
    const hidden = await withLog(() =>
      runWithTicks(
        spacingCheck(
          hiddenRoot,
          ['--reference', 'http://example.test', '--json', 'hidden-img.json'],
          { loadPlaywright: async () => hiddenFake },
        ),
      ),
    );
    assert.equal(hidden.code, 0, hidden.text);
    assert.equal(hidden.text.includes('settling timeout'), false);
    const hiddenJson = JSON.parse(
      fs.readFileSync(path.join(hiddenRoot, 'hidden-img.json'), 'utf8'),
    );
    assert.equal(
      hiddenJson.warnings.some((w) => String(w.warning).includes('settling timeout')),
      false,
    );
    assert.ok(hiddenJson.summary.length);

    const stuckRoot = site();
    const stuckFake = vmPlaywright({
      fakeTimers: true,
      pages: {
        'http://example.test/': { html: stuckPage },
        'http://localhost:4173/': { html: buildHtml() },
      },
    });
    const stuck = await withLog(() =>
      runWithTicks(
        spacingCheck(
          stuckRoot,
          ['--reference', 'http://example.test', '--json', 'stuck-img.json'],
          {
            loadPlaywright: async () => stuckFake,
          },
        ),
      ),
    );
    assert.equal(stuck.code, 0, stuck.text);
    assert.match(stuck.text, /warning \/ desktop reference: settling timeout: /);
    assert.match(stuck.text, new RegExp(stuckSrc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    const stuckJson = JSON.parse(fs.readFileSync(path.join(stuckRoot, 'stuck-img.json'), 'utf8'));
    assert.equal(stuckJson.warnings[0].warning, `settling timeout: ${stuckSrc}`);
    assert.ok(stuckJson.summary.length);
  });
});

test('a never-settling page ends at 15 seconds with a warning and is still measured', async () => {
  await withFakeTimers(async () => {
    const root = site();
    const fake = vmPlaywright({
      fakeTimers: true,
      pages: {
        'http://example.test/': {
          html: genericHtml(),
          onReady(current) {
            current.window.__animations = [
              {
                playState: 'running',
                effect: { getTiming: () => ({ iterations: 1 }) },
                timeline: current.document.timeline,
                finished: new Promise(() => {}),
              },
            ];
          },
        },
        'http://localhost:4173/': { html: buildHtml() },
      },
    });
    const { code, text } = await withLog(() =>
      runWithTicks(
        spacingCheck(root, ['--reference', 'http://example.test', '--json', 'timeout.json'], {
          loadPlaywright: async () => fake,
        }),
      ),
    );
    assert.equal(code, 0, text);
    assert.match(text, /warning \/ desktop reference: settling timeout/);
    const json = JSON.parse(fs.readFileSync(path.join(root, 'timeout.json'), 'utf8'));
    assert.equal(json.warnings[0].warning, 'settling timeout');
    assert.ok(json.summary.length);
  });
});

test('Squarespace auto-layout list and gallery fixtures give the right top, bottom and items', () => {
  const doc = stubDom(
    `<main>
      <section class="page-section" data-sqsp-section="auto-layout">
        <div class="user-items-list">
          <div class="list-title" id="title"></div>
          <div class="list-body" id="list">
            <div class="list-item" id="i0"></div>
            <div class="list-item" id="i1"></div>
          </div>
          <a class="list-item-content__button" id="btn"></a>
          <style></style>
        </div>
      </section>
      <section class="page-section gallery-section">
        <div class="gallery-grid-wrapper" id="gal">
          <div class="gallery-grid-item" id="g0"></div>
          <div class="gallery-grid-item" id="g1"></div>
        </div>
      </section>
    </main>`,
    [
      {
        sel: 'section[data-sqsp-section="auto-layout"]',
        box: box(0, 0, 400, 200),
        cell: '10px',
        children: [
          { sel: '#title', box: box(20, 30, 100, 20) },
          {
            sel: '#list',
            box: box(20, 60, 200, 80),
            children: [
              { sel: '#i0', box: box(20, 60, 80, 30) },
              { sel: '#i1', box: box(120, 60, 80, 30) },
            ],
          },
          { sel: '#btn', box: box(20, 150, 60, 20) },
        ],
      },
      {
        sel: 'section.gallery-section',
        box: box(0, 220, 400, 180),
        cell: '10px',
        children: [
          {
            sel: '#gal',
            box: box(10, 250, 380, 120),
            children: [
              { sel: '#g0', box: box(10, 250, 80, 80) },
              { sel: '#g1', box: box(110, 250, 80, 80) },
            ],
          },
        ],
      },
    ],
  );
  const measured = measureDocument(doc, { kind: 'reference', ...MEASURE_DEFAULTS });
  assert.equal(measured.sections[0].widgets.length, 3);
  assert.equal(measured.sections[0].top, 30);
  assert.equal(measured.sections[0].bottom, 30);
  assert.equal(measured.sections[0].widgets[1].items.length, 2);
  assert.equal(measured.sections[1].widgets.length, 1);
  assert.equal(measured.sections[1].top, 30);
  assert.equal(measured.sections[1].widgets[0].items.length, 2);

  const overridden = measureDocument(doc, {
    kind: 'reference',
    ...MEASURE_DEFAULTS,
    selectors: { widgets: '.fe-block', items: '.list-item' },
  });
  assert.equal(overridden.sections[0].widgets.length, 0);
});

test('opacity-0 content is still measured', () => {
  const doc = stubDom(
    `<main data-router-view>
      <section class="sec">
        <div class="wgt" id="fade"></div>
      </section>
    </main>`,
    [
      {
        sel: 'section.sec',
        box: box(0, 0, 400, 200),
        cell: '10px',
        children: [{ sel: '#fade', box: box(20, 40, 100, 30) }],
      },
    ],
  );
  doc.querySelector('#fade').style.opacity = '0';
  const measured = measureDocument(doc, { kind: 'build', ...MEASURE_DEFAULTS });
  assert.equal(measured.sections[0].widgets.length, 1);
  assert.equal(measured.sections[0].top, 40);
});

test('pair composition waits for decode, sizes two 390 px images to 780 px, and skips a failed decode', async () => {
  const root = site();
  const shotsDir = path.join(root, 'shots');
  let decoded = 0;
  const fake = vmPlaywright({
    pages: sitePages(genericHtml()),
    onPair(current) {
      for (const img of current.document.querySelectorAll('img')) {
        const orig = img.decode;
        img.decode = async () => {
          decoded += 1;
          return orig();
        };
      }
    },
  });
  const origShot = fake.chromium.launch;
  fake.chromium.launch = async () => {
    const browser = await origShot();
    const wrap = (page) => {
      const shot = page.screenshot.bind(page);
      page.screenshot = async (opts) => {
        if (String(opts.path || '').includes('-pair.jpg')) assert.ok(decoded >= 2);
        return shot(opts);
      };
      return page;
    };
    const newPage = browser.newPage.bind(browser);
    browser.newPage = async () => wrap(await newPage());
    return browser;
  };
  await spacingCheck(root, ['--reference', 'http://example.test', '--shots', shotsDir], {
    loadPlaywright: async () => fake,
  });
  const pairShot = fake.shots.calls.find((c) =>
    String(c.path).endsWith('phone-home-0-hero-pair.jpg'),
  );
  assert.equal(pairShot.clip.width, 780);

  const failRoot = site();
  const failShots = path.join(failRoot, 'shots');
  const failing = vmPlaywright({
    pages: sitePages(genericHtml()),
    onPair(current) {
      for (const img of current.document.querySelectorAll('img'))
        img.setAttribute('data-decode', 'fail');
      applyLayout(current.document, current.window, { width: 1280, height: 720 });
    },
  });
  const { code } = await withLog(() =>
    spacingCheck(
      failRoot,
      ['--reference', 'http://example.test', '--shots', failShots, '--json', 'pair.json'],
      { loadPlaywright: async () => failing },
    ),
  );
  assert.equal(code, 2);
  assert.equal(fs.existsSync(path.join(failShots, 'desktop-home-0-hero-pair.jpg')), false);
});

test('summary lists every matched section and footer before other rows; --sections-only keeps section rows', async () => {
  const root = site();
  const sides = {
    reference: {
      sections: [measuredSection({ id: 'hero', height: 100 })],
      footer: [measuredSection({ id: 'sec-foot', height: 80 })],
    },
    build: {
      sections: [measuredSection({ id: 'hero', height: 100 })],
      footer: [measuredSection({ id: 'sec-foot', height: 80 })],
    },
  };
  sides.build.sections[0].widgets = [widget(box(0, 10, 20, 20)), widget(box(40, 10, 20, 20))];
  const { code, text } = await withLog(() =>
    spacingCheck(root, ['--reference', 'http://example.test', '--json', 'sum.json'], {
      loadPlaywright: async () => fakePlaywright(sides),
    }),
  );
  assert.equal(code, 1);
  const json = JSON.parse(fs.readFileSync(path.join(root, 'sum.json'), 'utf8'));
  assert.equal(json.summary.length, 4);
  assert.ok(json.summary.every((s) => s.id));
  assert.ok(
    text.indexOf('summary ') < text.indexOf('unmatched') ||
      text.indexOf('summary ') < text.indexOf('widget'),
  );
  const only = await withLog(() =>
    spacingCheck(
      root,
      ['--reference', 'http://example.test', '--sections-only', '--json', 'only.json'],
      { loadPlaywright: async () => fakePlaywright(sides) },
    ),
  );
  assert.equal(only.code, 0);
  const filtered = JSON.parse(fs.readFileSync(path.join(root, 'only.json'), 'utf8'));
  assert.equal(filtered.summary.length, 4);
  assert.equal(
    filtered.unmatched.some((u) => String(u.item).startsWith('widget')),
    false,
  );
  assert.equal(
    filtered.differences.some((d) => String(d.item).includes('widget')),
    false,
  );
  assert.deepEqual(filtered.headers, []);
});

test('default header widths stay 1440, 1280, 1024; --header-widths uses the given list', async () => {
  const root = site();
  const shotsDir = path.join(root, 'shots');
  const withShots = vmPlaywright({ pages: sitePages(genericHtml()) });
  await spacingCheck(root, ['--reference', 'http://example.test', '--shots', shotsDir], {
    loadPlaywright: async () => withShots,
  });
  const headerShots = withShots.shots.calls
    .map((c) => path.basename(c.path || ''))
    .filter((n) => n.startsWith('header-') && n.endsWith('-ref.png'));
  assert.deepEqual(headerShots, [
    'header-1440-ref.png',
    'header-1280-ref.png',
    'header-1024-ref.png',
  ]);

  const custom = vmPlaywright({ pages: sitePages(genericHtml()) });
  await spacingCheck(
    root,
    ['--reference', 'http://example.test', '--header-widths', '1100,900', '--json', 'hw.json'],
    { loadPlaywright: async () => custom },
  );
  const json = JSON.parse(fs.readFileSync(path.join(root, 'hw.json'), 'utf8'));
  assert.deepEqual(
    json.headers.map((h) => h.width),
    [1100, 900],
  );
  assert.equal(
    custom.shots.calls.some((c) => String(c.path || '').includes('header-')),
    false,
  );

  const customShots = vmPlaywright({ pages: sitePages(genericHtml()) });
  await spacingCheck(
    root,
    ['--reference', 'http://example.test', '--shots', shotsDir, '--header-widths', '1100,900,1100'],
    { loadPlaywright: async () => customShots },
  );
  const customHeader = customShots.shots.calls
    .map((c) => path.basename(c.path || ''))
    .filter((n) => n.startsWith('header-') && n.endsWith('-ref.png'));
  assert.deepEqual(customHeader, ['header-1100-ref.png', 'header-900-ref.png']);
});

test('invalid --header-widths lists exit 2', async () => {
  const root = site();
  for (const list of ['', '0', '-1', '10.5', 'abc', '1100,']) {
    const code = await spacingCheck(root, [
      '--reference',
      'http://example.test',
      '--header-widths',
      list,
    ]);
    assert.equal(code, 2, list);
  }
});

test('--help and docs/agents.md list every spacing-check option', async () => {
  const { text } = await withLog(() => spacingCheck(site(), ['--help']));
  const docs = fs.readFileSync(new URL('../../docs/agents.md', import.meta.url), 'utf8');
  for (const flag of [
    '--reference',
    '--build',
    '--map',
    '--json',
    '--tolerance',
    '--shots',
    '--full-page',
    '--jpeg-quality',
    '--sections-only',
    '--header-widths',
    '--root',
  ]) {
    assert.match(text, new RegExp(flag));
    assert.match(docs, new RegExp(flag));
  }
});
