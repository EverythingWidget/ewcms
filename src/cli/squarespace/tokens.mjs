import fs from 'node:fs';
import path from 'node:path';
import { BROWSER_HELP, loadPage, PLAYWRIGHT_HELP, resolvePlaywright } from '../browser.mjs';
import { applyBoxes } from './measure.mjs';

/* global document, getComputedStyle, window */

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'phone', width: 390, height: 844 },
];

function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function hexByte(n) {
  return clampByte(n).toString(16).padStart(2, '0');
}

function rgbHex(r, g, b) {
  return `#${hexByte(r)}${hexByte(g)}${hexByte(b)}`;
}

function hueRgb(p, q, t) {
  let x = t;
  if (x < 0) x += 1;
  if (x > 1) x -= 1;
  if (x < 1 / 6) return p + (q - p) * 6 * x;
  if (x < 1 / 2) return q;
  if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
  return p;
}

function hslToHex(h, s, l) {
  const hh = (((h % 360) + 360) % 360) / 360;
  const ss = Math.max(0, Math.min(100, s)) / 100;
  const ll = Math.max(0, Math.min(100, l)) / 100;
  if (ss === 0) {
    const v = ll * 255;
    return rgbHex(v, v, v);
  }
  const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss;
  const p = 2 * ll - q;
  return rgbHex(
    hueRgb(p, q, hh + 1 / 3) * 255,
    hueRgb(p, q, hh) * 255,
    hueRgb(p, q, hh - 1 / 3) * 255,
  );
}

function parseNums(text) {
  return [...String(text).matchAll(/-?\d*\.?\d+(?:e[-+]?\d+)?%?/gi)].map((m) => m[0]);
}

function pctOrNum(raw, scale) {
  if (raw.endsWith('%')) return (Number(raw.slice(0, -1)) / 100) * scale;
  return Number(raw);
}

export function toHex(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();
  if (lower === 'transparent') return 'transparent';
  const hex = lower.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/);
  if (hex) {
    const h = hex[1];
    if (h.length === 3) return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`;
    if (h.length === 8 && h.slice(6) === '00') return 'transparent';
    return `#${h.slice(0, 6)}`;
  }
  if (lower.startsWith('rgb')) {
    const nums = parseNums(raw);
    if (nums.length < 3) return raw;
    const r = pctOrNum(nums[0], 255);
    const g = pctOrNum(nums[1], 255);
    const b = pctOrNum(nums[2], 255);
    const a = nums[3] == null ? 1 : pctOrNum(nums[3], 1);
    if (a === 0) return 'transparent';
    return rgbHex(r, g, b);
  }
  const hslBody = lower.startsWith('hsl')
    ? raw.slice(raw.indexOf('(') + 1, raw.lastIndexOf(')'))
    : raw;
  const hslNums = parseNums(hslBody);
  if (
    (lower.startsWith('hsl') || /^[\d.\s,%/-]+$/.test(raw)) &&
    hslNums.length >= 3 &&
    (hslNums[1].endsWith('%') || lower.startsWith('hsl') || raw.includes(','))
  ) {
    const h = Number(hslNums[0].replace('%', ''));
    const s = Number(hslNums[1].replace('%', ''));
    const l = Number(hslNums[2].replace('%', ''));
    const a = hslNums[3] == null ? 1 : pctOrNum(hslNums[3], 1);
    if (a === 0) return 'transparent';
    if ([h, s, l].every((n) => Number.isFinite(n))) return hslToHex(h, s, l);
  }
  return raw;
}

function bump(map, key, extra) {
  const row = map.get(key);
  if (row) {
    row.count += 1;
    return row;
  }
  const next = { ...extra, count: 1 };
  map.set(key, next);
  return next;
}

function grouped(map) {
  return [...map.values()].sort(
    (a, b) =>
      b.count - a.count ||
      String(a.color || a.tag || '').localeCompare(String(b.color || b.tag || '')),
  );
}

function mdCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|');
}

function table(headers, rows) {
  let out = `| ${headers.join(' | ')} |\n| ${headers.map(() => '---').join(' | ')} |\n`;
  for (const row of rows) out += `| ${row.map(mdCell).join(' | ')} |\n`;
  return out;
}

export function tokensMarkdown(tokens) {
  let out = `# Tokens\n\nSource: ${tokens.source}\n\n`;
  if (tokens.errors?.length) {
    out += '## Errors\n\n';
    out += table(
      ['page', 'viewport', 'error'],
      tokens.errors.map((e) => [e.page, e.viewport, e.error]),
    );
    out += '\n';
  }
  out += '## Palette variables\n\n';
  out += table(
    ['name', 'hex'],
    Object.entries(tokens.palette.variables).map(([name, hex]) => [name, hex]),
  );
  out += '\n## Background colours\n\n';
  out += table(
    ['colour', 'count'],
    tokens.palette.backgrounds.map((r) => [r.color, r.count]),
  );
  out += '\n## Text colours\n\n';
  out += table(
    ['colour', 'count'],
    tokens.palette.text.map((r) => [r.color, r.count]),
  );
  out += '\n## Fonts\n\n';
  out += table(
    ['role', 'family', 'weight', 'computed family', 'computed weight'],
    ['heading', 'body', 'nav'].map((role) => {
      const f = tokens.fonts[role] || {};
      return [role, f.family, f.weight, f.computedFamily, f.computedWeight];
    }),
  );
  for (const viewport of ['desktop', 'phone']) {
    out += `\n## Type ${viewport}\n\n`;
    out += table(
      [
        'tag',
        'class',
        'family',
        'size',
        'weight',
        'line height',
        'letter spacing',
        'transform',
        'colour',
        'align',
        'count',
        'example',
      ],
      (tokens.type[viewport] || []).map((r) => [
        r.tag,
        r.sqsClass,
        r.family,
        r.size,
        r.weight,
        r.lineHeight,
        r.letterSpacing,
        r.textTransform,
        r.color,
        r.align,
        r.count,
        r.example,
      ]),
    );
    out += `\n## Buttons ${viewport}\n\n`;
    out += table(
      [
        'where',
        'family',
        'size',
        'weight',
        'transform',
        'colour',
        'background',
        'radius',
        'padding',
        'border',
        'width',
        'height',
        'count',
        'example',
      ],
      (tokens.buttons[viewport] || []).map((r) => [
        r.where,
        r.family,
        r.size,
        r.weight,
        r.textTransform,
        r.color,
        r.background,
        r.borderRadius,
        `${r.padding.top} ${r.padding.right} ${r.padding.bottom} ${r.padding.left}`,
        r.border,
        r.width,
        r.height,
        r.count,
        r.example,
      ]),
    );
    const header = tokens.header[viewport] || {};
    out += `\n## Header ${viewport}\n\n`;
    out += table(
      ['height', 'background', 'bottom border', 'nav', 'logo'],
      [
        [
          header.height,
          header.background,
          header.borderBottom,
          header.nav
            ? `${header.nav.family} ${header.nav.size} ${header.nav.weight} ${header.nav.color}`
            : '',
          header.logo ? `${header.logo.width}×${header.logo.height}` : '',
        ],
      ],
    );
    out += `\n## Content width ${viewport}\n\n${tokens.contentWidth[viewport] ?? ''}\n`;
  }
  out += '\n## Section themes\n\n';
  out += table(
    ['theme', 'background', 'count'],
    tokens.sectionThemes.map((r) => [r.theme, r.background, r.count]),
  );
  out += '\n## Section theme members\n\n';
  const memberRows = [];
  for (const group of tokens.sectionThemes) {
    for (const member of group.members || []) {
      memberRows.push([
        group.theme,
        group.background,
        member.page,
        member.index,
        member.desktopHeight,
        member.phoneHeight,
        member.backgroundImage,
      ]);
    }
  }
  out += table(
    ['theme', 'background', 'page', 'index', 'desktop height', 'phone height', 'background image'],
    memberRows,
  );
  return out;
}

export function measureTokens() {
  const visible = (el) => {
    if (!el || el.nodeType !== 1) return false;
    if (el.hidden) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    return true;
  };
  const textOf = (el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const sqsClass = (el) =>
    [...el.classList].find((name) => name.startsWith('sqsrte-')) ||
    [...(el.querySelector('[class*="sqsrte-"]')?.classList || [])].find((name) =>
      name.startsWith('sqsrte-'),
    ) ||
    '';
  const styleOf = (el) => {
    const cs = getComputedStyle(el);
    const size = parseFloat(cs.fontSize) || 0;
    const lh = cs.lineHeight === 'normal' ? size * 1.2 : parseFloat(cs.lineHeight) || 0;
    return {
      family: cs.fontFamily,
      size: cs.fontSize,
      weight: cs.fontWeight,
      lineHeight: size ? String(Math.round((lh / size) * 1000) / 1000) : cs.lineHeight,
      letterSpacing: cs.letterSpacing,
      textTransform: cs.textTransform,
      color: cs.color,
      align: cs.textAlign,
    };
  };
  const root = getComputedStyle(document.documentElement);
  const cssVar = (name) => root.getPropertyValue(name).trim();
  const first = (sel, scope = document) => {
    for (const el of scope.querySelectorAll(sel)) if (visible(el)) return el;
    return null;
  };
  const headingEl = first('h1, h2, h3, h4');
  const bodyEl = first('p');
  const phoneView = (window.innerWidth || document.documentElement.clientWidth || 0) <= 500;
  const navEl = phoneView
    ? first('.header-nav-item a') || document.querySelector('.header-menu-nav-item a')
    : document.querySelector('.header-display-desktop .header-nav-item a, .header-nav-item a');
  const fontPack = (el, familyVar, weightVar) => ({
    family: cssVar(familyVar),
    weight: cssVar(weightVar),
    computedFamily: el ? getComputedStyle(el).fontFamily : '',
    computedWeight: el ? getComputedStyle(el).fontWeight : '',
  });
  const type = [];
  const pushType = (el, tag) => {
    if (!visible(el)) return;
    const st = styleOf(el);
    type.push({
      tag,
      sqsClass: sqsClass(el),
      ...st,
      text: textOf(el).slice(0, 120),
    });
  };
  for (const scope of document.querySelectorAll('main, footer')) {
    for (const tag of ['h1', 'h2', 'h3', 'h4']) {
      for (const el of scope.querySelectorAll(tag)) pushType(el, tag);
    }
    for (const el of scope.querySelectorAll('p')) pushType(el, 'p');
    for (const el of scope.querySelectorAll('li')) pushType(el, 'li');
    for (const el of scope.querySelectorAll('.list-item-content__title'))
      pushType(el, 'list-item-title');
    for (const el of scope.querySelectorAll('.list-item-content__description'))
      pushType(el, 'list-item-description');
  }
  const buttons = [];
  const buttonSel =
    'a.sqs-block-button-element, a.btn, button.btn, .list-item-content__button, .header-actions-action--cta a, .header-actions-action--cta button';
  for (const el of document.querySelectorAll(buttonSel)) {
    if (!visible(el)) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const where = el.closest('header') ? 'header' : el.closest('footer') ? 'footer' : 'page';
    buttons.push({
      where,
      family: cs.fontFamily,
      size: cs.fontSize,
      weight: cs.fontWeight,
      textTransform: cs.textTransform,
      color: cs.color,
      background: cs.backgroundColor,
      borderRadius: cs.borderRadius,
      padding: {
        top: cs.paddingTop,
        right: cs.paddingRight,
        bottom: cs.paddingBottom,
        left: cs.paddingLeft,
      },
      border: `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`,
      width: Math.round(r.width),
      height: Math.round(r.height),
      text: textOf(el).slice(0, 120),
    });
  }
  const backgrounds = [];
  const textColors = [];
  const sections = [];
  const sectionEls = document.querySelectorAll(
    'main section[data-section-id], main section.page-section, #footer-sections section[data-section-id], #footer-sections section.page-section, footer section[data-section-id], footer section.page-section',
  );
  const seen = new Set();
  const tracksOf = (value) =>
    [...String(value || '').matchAll(/-?\d*\.?\d+px/g)].map((m) => parseFloat(m[0]));
  const innerContent = (section) => {
    const wrapper = section.querySelector('.content-wrapper') || section;
    const content = section.querySelector('.content') || wrapper;
    const wrapBox = wrapper.getBoundingClientRect();
    const wrapCs = getComputedStyle(wrapper);
    const contentBox = content.getBoundingClientRect();
    const contentCs = getComputedStyle(content);
    let left = contentBox.left + (parseFloat(contentCs.paddingLeft) || 0);
    let right = contentBox.right - (parseFloat(contentCs.paddingRight) || 0);
    left = Math.max(left, wrapBox.left + (parseFloat(wrapCs.paddingLeft) || 0));
    right = Math.min(right, wrapBox.right - (parseFloat(wrapCs.paddingRight) || 0));
    const wrapWidth = Math.round(wrapBox.width);
    const engine = section.querySelector('.fluid-engine');
    if (engine && Math.round(right - left) >= wrapWidth) {
      const engineBox = engine.getBoundingClientRect();
      const engineCs = getComputedStyle(engine);
      const tracks = tracksOf(engineCs.gridTemplateColumns);
      const gap = parseFloat(engineCs.columnGap) || 0;
      if (tracks.length >= 3) {
        left = Math.max(left, engineBox.left + tracks[0] + gap);
        right = Math.min(right, engineBox.right - tracks[tracks.length - 1] - gap);
      }
    }
    const width = Math.round(right - left);
    return { width, contained: width > 0 && wrapWidth > 0 && width < wrapWidth };
  };
  let index = 0;
  for (const section of sectionEls) {
    if (seen.has(section) || !visible(section)) continue;
    seen.add(section);
    const bgEl = section.querySelector('.section-background') || section;
    const bg = getComputedStyle(bgEl).backgroundColor;
    backgrounds.push(bg);
    const bgImage =
      getComputedStyle(bgEl).backgroundImage !== 'none' ||
      Boolean(bgEl.querySelector('img, [data-src], [data-image]'));
    sections.push({
      index,
      theme: section.getAttribute('data-section-theme') || '',
      background: bg,
      backgroundImage: bgImage,
      height: Math.round(section.getBoundingClientRect().height),
    });
    index += 1;
    for (const el of section.querySelectorAll('h1, h2, h3, h4, p, li, a, span')) {
      if (visible(el) && textOf(el)) textColors.push(getComputedStyle(el).color);
    }
  }
  const header = document.querySelector('header');
  const headerBgEl = first('.header-background-solid') || first('.header-background') || header;
  if (headerBgEl && visible(headerBgEl))
    backgrounds.push(getComputedStyle(headerBgEl).backgroundColor);
  const headerBox = header ? header.getBoundingClientRect() : null;
  const headerBgCs = headerBgEl ? getComputedStyle(headerBgEl) : null;
  const headerBorderEl = header ? header.querySelector('.header-border') || header : null;
  const headerBorderCs = headerBorderEl ? getComputedStyle(headerBorderEl) : null;
  const navCs = navEl ? getComputedStyle(navEl) : null;
  const logo = header ? first('.header-title-logo img, .header-title img, img', header) : null;
  const logoBox = logo ? logo.getBoundingClientRect() : null;
  let contentWidth = null;
  let fallbackWidth = null;
  for (const section of sectionEls) {
    if (!visible(section)) continue;
    const inner = innerContent(section);
    if (fallbackWidth == null && inner.width) fallbackWidth = inner.width;
    if (inner.contained) {
      contentWidth = inner.width;
      break;
    }
  }
  if (contentWidth == null) contentWidth = fallbackWidth;
  return {
    paletteVars: {
      white: cssVar('--white-hsl'),
      black: cssVar('--black-hsl'),
      accent: cssVar('--accent-hsl'),
      lightAccent: cssVar('--lightAccent-hsl'),
      darkAccent: cssVar('--darkAccent-hsl'),
    },
    backgrounds,
    textColors,
    fonts: {
      heading: fontPack(headingEl, '--heading-font-font-family', '--heading-font-font-weight'),
      body: fontPack(bodyEl, '--body-font-font-family', '--body-font-font-weight'),
      nav: fontPack(
        navEl,
        '--site-navigation-font-font-family',
        '--site-navigation-font-font-weight',
      ),
    },
    type,
    buttons,
    sections,
    header: header
      ? {
          height: headerBox ? Math.round(headerBox.height) : 0,
          background: headerBgCs.backgroundColor,
          borderBottom: `${headerBorderCs.borderBottomWidth} ${headerBorderCs.borderBottomStyle} ${headerBorderCs.borderBottomColor}`,
          nav: navCs
            ? {
                family: navCs.fontFamily,
                size: navCs.fontSize,
                weight: navCs.fontWeight,
                color: navCs.color,
              }
            : null,
          logo: logoBox
            ? { width: Math.round(logoBox.width), height: Math.round(logoBox.height) }
            : null,
        }
      : null,
    contentWidth,
  };
}

export function measureBoxes() {
  const visible = (el) => {
    if (!el || el.nodeType !== 1) return false;
    if (el.hidden) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    return true;
  };
  const pageBox = (el) => {
    const r = el.getBoundingClientRect();
    const x = r.left + (window.scrollX || window.pageXOffset || 0);
    const y = r.top + (window.scrollY || window.pageYOffset || 0);
    return {
      x: Math.round(x),
      y: Math.round(y),
      width: Math.round(r.width),
      height: Math.round(r.height),
    };
  };
  const blockIdOf = (el) => {
    const wrap = el.classList?.contains('fe-block') ? el : el.closest?.('.fe-block') || el;
    const cls = [...(wrap.classList || [])].find(
      (name) => name.startsWith('fe-block-') && name !== 'fe-block',
    );
    if (cls) return cls.slice('fe-block-'.length);
    const block = el.classList?.contains('sqs-block') ? el : el.querySelector?.('.sqs-block');
    const id = (block || el).id || '';
    return id.replace(/^block-/, '');
  };
  const blockEl = (section) => {
    const wraps = [...section.querySelectorAll('.fe-block')].filter(
      (el) => !el.parentElement?.closest('.fe-block'),
    );
    if (wraps.length) return wraps;
    return [...section.querySelectorAll('.sqs-block')].filter(
      (el) => !el.parentElement?.closest('.sqs-block'),
    );
  };
  const contentSpanOf = (section, box) => {
    const scrollX = window.scrollX || window.pageXOffset || 0;
    const wrapper = section.querySelector('.content-wrapper') || section;
    const content = section.querySelector('.content') || wrapper;
    const wrapBox = wrapper.getBoundingClientRect();
    const wrapCs = getComputedStyle(wrapper);
    const contentBox = content.getBoundingClientRect();
    const contentCs = getComputedStyle(content);
    let left = contentBox.left + (parseFloat(contentCs.paddingLeft) || 0);
    let right = contentBox.right - (parseFloat(contentCs.paddingRight) || 0);
    left = Math.max(left, wrapBox.left + (parseFloat(wrapCs.paddingLeft) || 0));
    right = Math.min(right, wrapBox.right - (parseFloat(wrapCs.paddingRight) || 0));
    const engine = section.querySelector('.fluid-engine');
    if (engine) {
      const engineBox = engine.getBoundingClientRect();
      const engineCs = getComputedStyle(engine);
      const tracks = [...String(engineCs.gridTemplateColumns || '').matchAll(/-?\d*\.?\d+px/g)].map(
        (m) => parseFloat(m[0]),
      );
      const gap = parseFloat(engineCs.columnGap) || 0;
      if (tracks.length >= 3) {
        left = Math.max(left, engineBox.left + tracks[0] + gap);
        right = Math.min(right, engineBox.right - tracks[tracks.length - 1] - gap);
      }
    }
    const bleed =
      section.querySelector('.user-items-list') ||
      section.querySelector('.gallery-grid-wrapper') ||
      section.querySelector('.gallery-grid');
    if (bleed) {
      const bleedBox = bleed.getBoundingClientRect();
      left = bleedBox.left;
      right = bleedBox.right;
    } else if (
      !engine &&
      !section.querySelector('.content') &&
      !section.querySelector('.content-wrapper')
    ) {
      const blocks = blockEl(section).filter((el) => visible(el));
      if (blocks.length) {
        left = Math.min(...blocks.map((el) => el.getBoundingClientRect().left));
        right = Math.max(...blocks.map((el) => el.getBoundingClientRect().right));
      }
    }
    if (!Number.isFinite(left)) left = box.x;
    if (!Number.isFinite(right)) right = box.x + box.width;
    return {
      left: Math.round(left + scrollX),
      right: Math.round(right + scrollX),
    };
  };
  const listPartsOf = (section) => {
    const list = section.querySelector('.user-items-list');
    if (!list) return [];
    const parts = [];
    for (const child of list.children) {
      if (!visible(child)) continue;
      const cls = [...child.classList].join(' ');
      let role = 'list';
      if (/title/i.test(cls) || child.querySelector('.list-section-title')) role = 'title';
      else if (
        /button/i.test(cls) ||
        child.querySelector('.list-section-button, .list-section-button-container')
      )
        role = 'button';
      else if (
        child.matches('ul, .user-items-list-item-container') ||
        child.querySelector('.user-items-list-item-container, .list-item')
      )
        role = 'list';
      parts.push({ role, id: '', box: pageBox(child) });
    }
    return parts;
  };
  const galleryBoxOf = (section) => {
    const wrap =
      section.querySelector('.gallery-grid-wrapper') ||
      section.querySelector('.gallery-grid') ||
      section;
    return visible(wrap) ? pageBox(wrap) : null;
  };
  const measureSection = (section) => {
    if (!visible(section)) return null;
    const box = pageBox(section);
    const cs = getComputedStyle(section);
    const viewW = window.innerWidth || document.documentElement.clientWidth || 0;
    const span = contentSpanOf(section, box);
    const fullWidth = viewW > 0 && span.left <= 1 && span.right >= viewW - 1;
    const list = section.querySelector('[data-controller^="UserItemsList"], .user-items-list');
    const gallery =
      section.classList.contains('gallery-section') ||
      section.getAttribute('data-sqsp-section') === 'gallery';
    const blocks = [];
    if (list) {
      const parts = listPartsOf(section);
      const listPart = parts.find((p) => p.role === 'list') || parts[0];
      blocks.push({
        id: '',
        kind: 'list',
        box: listPart?.box || null,
        parts,
      });
    } else if (gallery) {
      blocks.push({ id: '', kind: 'gallery', box: galleryBoxOf(section) });
    } else {
      for (const el of blockEl(section)) {
        if (!visible(el)) continue;
        blocks.push({ id: blockIdOf(el), box: pageBox(el) });
      }
    }
    return {
      id: section.getAttribute('data-section-id') || '',
      box,
      padding: {
        top: Math.round(parseFloat(cs.paddingTop) || 0),
        bottom: Math.round(parseFloat(cs.paddingBottom) || 0),
      },
      fullWidth,
      contentLeft: span.left,
      blocks,
    };
  };
  const main = document.querySelector('main') || document;
  const footerRoot = document.querySelector('#footer-sections') || document.querySelector('footer');
  const sections = [...main.querySelectorAll('section[data-section-id]')]
    .map(measureSection)
    .filter(Boolean);
  const footer = footerRoot
    ? [...footerRoot.querySelectorAll('section[data-section-id]')]
        .map(measureSection)
        .filter(Boolean)
    : [];
  return {
    width: window.innerWidth || document.documentElement.clientWidth || 0,
    height: window.innerHeight || document.documentElement.clientHeight || 0,
    sections,
    footer,
  };
}

function pageUrl(base, pagePath) {
  return new URL(pagePath, base).href;
}

function uniquePages(pages) {
  const seen = new Set();
  const out = [];
  const add = (p) => {
    const pathName = p === '' ? '/' : p;
    if (seen.has(pathName)) return;
    seen.add(pathName);
    out.push(pathName);
  };
  add('/');
  for (const page of pages || []) add(page.path || page);
  return out;
}

function convertFonts(fonts) {
  const out = {};
  for (const role of ['heading', 'body', 'nav']) {
    const f = fonts?.[role] || {};
    out[role] = {
      family: f.family || '',
      weight: f.weight || '',
      computedFamily: f.computedFamily || '',
      computedWeight: f.computedWeight || '',
    };
  }
  return out;
}

export function aggregateTokens(samples, { source, errors }) {
  const paletteVars = {};
  const backgrounds = new Map();
  const text = new Map();
  const type = { desktop: new Map(), phone: new Map() };
  const buttons = { desktop: new Map(), phone: new Map() };
  const themes = new Map();
  const header = {};
  const contentWidth = {};
  let fonts = convertFonts();
  for (const sample of samples) {
    const m = sample.measured;
    if (!m) continue;
    if (!Object.keys(paletteVars).length && m.paletteVars) {
      for (const [name, value] of Object.entries(m.paletteVars)) paletteVars[name] = toHex(value);
    }
    if (!fonts.heading.family && m.fonts) fonts = convertFonts(m.fonts);
    if (sample.page === '/' && !header[sample.viewport] && m.header) {
      header[sample.viewport] = {
        height: m.header.height,
        background: toHex(m.header.background),
        borderBottom: m.header.borderBottom,
        nav: m.header.nav ? { ...m.header.nav, color: toHex(m.header.nav.color) } : null,
        logo: m.header.logo,
      };
    }
    if (m.contentWidth != null) {
      const viewW = sample.viewport === 'phone' ? 390 : 1440;
      const prev = contentWidth[sample.viewport];
      if (prev == null) contentWidth[sample.viewport] = m.contentWidth;
      else if (prev >= viewW && m.contentWidth < viewW)
        contentWidth[sample.viewport] = m.contentWidth;
    }
    for (const color of m.backgrounds || []) {
      const hex = toHex(color);
      bump(backgrounds, hex, { color: hex });
    }
    for (const color of m.textColors || []) {
      const hex = toHex(color);
      bump(text, hex, { color: hex });
    }
    for (const row of m.type || []) {
      const color = toHex(row.color);
      const key = [
        row.tag,
        row.sqsClass,
        row.family,
        row.size,
        row.weight,
        row.lineHeight,
        row.letterSpacing,
        row.textTransform,
        color,
        row.align,
      ].join('|');
      const groupedRow = bump(type[sample.viewport], key, {
        tag: row.tag,
        sqsClass: row.sqsClass || '',
        family: row.family,
        size: row.size,
        weight: row.weight,
        lineHeight: row.lineHeight,
        letterSpacing: row.letterSpacing,
        textTransform: row.textTransform,
        color,
        align: row.align,
        example: row.text || '',
      });
      if (!groupedRow.example && row.text) groupedRow.example = row.text;
    }
    for (const row of m.buttons || []) {
      const color = toHex(row.color);
      const background = toHex(row.background);
      const key = [
        row.where,
        row.family,
        row.size,
        row.weight,
        row.textTransform,
        color,
        background,
        row.borderRadius,
        row.padding?.top,
        row.padding?.right,
        row.padding?.bottom,
        row.padding?.left,
        row.border,
        row.width,
        row.height,
      ].join('|');
      const groupedRow = bump(buttons[sample.viewport], key, {
        where: row.where,
        family: row.family,
        size: row.size,
        weight: row.weight,
        textTransform: row.textTransform,
        color,
        background,
        borderRadius: row.borderRadius,
        padding: row.padding,
        border: row.border,
        width: row.width,
        height: row.height,
        example: row.text || '',
      });
      if (!groupedRow.example && row.text) groupedRow.example = row.text;
    }
    for (const [fallbackIndex, row] of (m.sections || []).entries()) {
      const background = toHex(row.background);
      const key = `${row.theme}|${background}`;
      const groupedRow = bump(themes, key, {
        theme: row.theme || '',
        background,
        members: [],
      });
      const index = row.index ?? fallbackIndex;
      let member = groupedRow.members.find(
        (item) => item.page === sample.page && item.index === index,
      );
      if (!member) {
        member = {
          page: sample.page,
          index,
          desktopHeight: null,
          phoneHeight: null,
          backgroundImage: Boolean(row.backgroundImage),
        };
        groupedRow.members.push(member);
      }
      if (sample.viewport === 'phone') member.phoneHeight = row.height;
      else member.desktopHeight = row.height;
      if (row.backgroundImage) member.backgroundImage = true;
    }
  }
  for (const viewport of VIEWPORTS) {
    if (!header[viewport.name]) {
      const hit = samples.find((s) => s.viewport === viewport.name && s.measured?.header);
      if (hit) {
        const h = hit.measured.header;
        header[viewport.name] = {
          height: h.height,
          background: toHex(h.background),
          borderBottom: h.borderBottom,
          nav: h.nav ? { ...h.nav, color: toHex(h.nav.color) } : null,
          logo: h.logo,
        };
      }
    }
    if (contentWidth[viewport.name] == null) {
      const hits = samples.filter(
        (s) => s.viewport === viewport.name && s.measured?.contentWidth != null,
      );
      const contained = hits.find((s) => s.measured.contentWidth < viewport.width);
      const hit = contained || hits[0];
      if (hit) contentWidth[viewport.name] = hit.measured.contentWidth;
    }
  }
  for (const row of themes.values()) row.count = row.members.length;
  return {
    version: 1,
    generated: new Date().toISOString(),
    source,
    viewports: Object.fromEntries(
      VIEWPORTS.map((v) => [v.name, { width: v.width, height: v.height }]),
    ),
    palette: {
      variables: paletteVars,
      backgrounds: grouped(backgrounds),
      text: grouped(text),
    },
    fonts,
    type: {
      desktop: grouped(type.desktop),
      phone: grouped(type.phone),
    },
    buttons: {
      desktop: grouped(buttons.desktop),
      phone: grouped(buttons.phone),
    },
    sectionThemes: grouped(themes),
    header,
    contentWidth,
    errors,
  };
}

export async function collectTokens({ source, pages, siteRoot, outDir, loadPlaywright }) {
  const resolve = loadPlaywright ?? resolvePlaywright;
  const playwright = await resolve(siteRoot);
  if (!playwright?.chromium) {
    console.error(PLAYWRIGHT_HELP);
    return 2;
  }
  const launch = { headless: true };
  if (process.env.CHROME) launch.executablePath = process.env.CHROME;
  let browser;
  try {
    browser = await playwright.chromium.launch(launch);
  } catch (err) {
    console.error(`${BROWSER_HELP} (${err.message})`);
    return 2;
  }
  const samples = [];
  const errors = [];
  try {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const paths = uniquePages(pages);
    for (const viewport of VIEWPORTS) {
      const page = await context.newPage();
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      for (const pagePath of paths) {
        const url = pageUrl(source, pagePath);
        try {
          await loadPage(page, url);
          const measured = await page.evaluate(measureTokens, { tokens: true });
          const boxes = await page.evaluate(measureBoxes);
          samples.push({ page: pagePath, viewport: viewport.name, url, measured, boxes });
        } catch (err) {
          errors.push({
            page: pagePath,
            viewport: viewport.name,
            error: err?.message || String(err),
          });
        }
      }
      await page.close();
    }
  } finally {
    if (browser) await browser.close();
  }
  const tokens = aggregateTokens(samples, { source, errors });
  fs.writeFileSync(path.join(outDir, 'tokens.json'), `${JSON.stringify(tokens, null, 2)}\n`);
  fs.writeFileSync(path.join(outDir, 'tokens.md'), tokensMarkdown(tokens));
  const inventoryFile = path.join(outDir, 'inventory.json');
  if (fs.existsSync(inventoryFile)) {
    const inventory = JSON.parse(fs.readFileSync(inventoryFile, 'utf8'));
    applyBoxes(inventory, samples);
    fs.writeFileSync(inventoryFile, `${JSON.stringify(inventory, null, 2)}\n`);
  }
  return 0;
}
