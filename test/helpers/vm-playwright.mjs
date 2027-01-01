import fs from 'node:fs';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';
import { parse } from 'espree';
import * as eslintScope from 'eslint-scope';
import globals from 'globals';

const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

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

function pngWithSize(width, height) {
  const buf = Buffer.from(PNG);
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  return buf;
}

function pngSize(buf) {
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function phoneViewport(viewport) {
  return (viewport?.width || 0) <= 500;
}

function attr(el, viewport, name) {
  const side = phoneViewport(viewport) ? `${name}-phone` : `${name}-desktop`;
  return el.getAttribute?.(side) || el.getAttribute?.(name) || '';
}

function parseBox(el, viewport) {
  const raw = attr(el, viewport, 'data-box');
  if (!raw) return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
  const [left, top, width, height] = raw.split(',').map(Number);
  return { left, top, width, height, right: left + width, bottom: top + height };
}

function parseBorder(raw) {
  const text = String(raw || '').trim();
  if (!text) return { width: '0px', style: 'none', color: 'rgb(0, 0, 0)' };
  const m = text.match(/^(\S+)\s+(\S+)\s+(.+)$/);
  if (!m) return { width: '0px', style: 'none', color: 'rgb(0, 0, 0)' };
  return { width: m[1], style: m[2], color: m[3] };
}

function parsePad(raw) {
  const parts = String(raw || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return { top: '0px', right: '0px', bottom: '0px', left: '0px' };
  if (parts.length === 1)
    return { top: parts[0], right: parts[0], bottom: parts[0], left: parts[0] };
  if (parts.length === 2)
    return { top: parts[0], right: parts[1], bottom: parts[0], left: parts[1] };
  if (parts.length === 3)
    return { top: parts[0], right: parts[1], bottom: parts[2], left: parts[1] };
  return { top: parts[0], right: parts[1], bottom: parts[2], left: parts[3] };
}

function cssVars(document) {
  const raw = document.documentElement.getAttribute('data-vars');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function applyLayout(document, window, viewport) {
  const styles = new Map();
  const vars = cssVars(document);
  for (const el of document.querySelectorAll('*')) {
    const b = parseBox(el, viewport);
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
    const border = parseBorder(attr(el, viewport, 'data-border'));
    const borderBottom = parseBorder(
      attr(el, viewport, 'data-border-bottom') || attr(el, viewport, 'data-border'),
    );
    const pad = parsePad(attr(el, viewport, 'data-padding'));
    styles.set(el, {
      display: attr(el, viewport, 'data-display') || (el.hidden ? 'none' : 'block'),
      visibility: el.getAttribute('data-visibility') || 'visible',
      opacity: el.getAttribute('data-opacity') || '1',
      cell: el.getAttribute('data-cell') || '10px',
      color: el.getAttribute('data-color') || 'rgb(0, 0, 0)',
      backgroundColor: el.getAttribute('data-bg') || 'rgba(0, 0, 0, 0)',
      backgroundImage: el.getAttribute('data-bg-image') || 'none',
      fontFamily: el.getAttribute('data-font') || '',
      fontSize: el.getAttribute('data-font-size') || '16px',
      fontWeight: el.getAttribute('data-font-weight') || '400',
      lineHeight: el.getAttribute('data-line-height') || 'normal',
      letterSpacing: el.getAttribute('data-letter-spacing') || 'normal',
      textTransform: el.getAttribute('data-transform') || 'none',
      textAlign: el.getAttribute('data-align') || 'start',
      paddingTop: pad.top,
      paddingRight: pad.right,
      paddingBottom: pad.bottom,
      paddingLeft: pad.left,
      borderRadius: el.getAttribute('data-radius') || '0px',
      borderTopWidth: border.width,
      borderTopStyle: border.style,
      borderTopColor: border.color,
      borderBottomWidth: borderBottom.width,
      borderBottomStyle: borderBottom.style,
      borderBottomColor: borderBottom.color,
      gridTemplateColumns: attr(el, viewport, 'data-grid-cols') || 'none',
      columnGap: el.getAttribute('data-col-gap') || '0px',
    });
  }
  window.getComputedStyle = (el) => {
    const spec = styles.get(el) || {};
    return {
      display: spec.display || 'block',
      visibility: spec.visibility || 'visible',
      opacity: spec.opacity || '1',
      color: spec.color || 'rgb(0, 0, 0)',
      backgroundColor: spec.backgroundColor || 'rgba(0, 0, 0, 0)',
      backgroundImage: spec.backgroundImage || 'none',
      fontFamily: spec.fontFamily || '',
      fontSize: spec.fontSize || '16px',
      fontWeight: spec.fontWeight || '400',
      lineHeight: spec.lineHeight || 'normal',
      letterSpacing: spec.letterSpacing || 'normal',
      textTransform: spec.textTransform || 'none',
      textAlign: spec.textAlign || 'start',
      paddingTop: spec.paddingTop || '0px',
      paddingRight: spec.paddingRight || '0px',
      paddingBottom: spec.paddingBottom || '0px',
      paddingLeft: spec.paddingLeft || '0px',
      borderRadius: spec.borderRadius || '0px',
      borderTopWidth: spec.borderTopWidth || '0px',
      borderTopStyle: spec.borderTopStyle || 'none',
      borderTopColor: spec.borderTopColor || 'rgb(0, 0, 0)',
      borderBottomWidth: spec.borderBottomWidth || '0px',
      borderBottomStyle: spec.borderBottomStyle || 'none',
      borderBottomColor: spec.borderBottomColor || 'rgb(0, 0, 0)',
      gridTemplateColumns: spec.gridTemplateColumns || 'none',
      columnGap: spec.columnGap || '0px',
      getPropertyValue: (name) => {
        if (name === '--cell') return spec.cell || '10px';
        if (vars[name] != null) return String(vars[name]);
        return '';
      },
    };
  };
  const boxes = [...document.querySelectorAll('*')].map((el) => parseBox(el, viewport).bottom);
  const height = Math.max(viewport.height, ...boxes, 1);
  Object.defineProperty(document.body, 'scrollHeight', { configurable: true, get: () => height });
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    configurable: true,
    get: () => height,
  });
  Object.defineProperty(document.documentElement, 'clientWidth', {
    configurable: true,
    get: () => viewport.width,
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

function freeIdentifiers(fnSource) {
  const ast = parse(`(${fnSource})`, {
    ecmaVersion: 'latest',
    sourceType: 'script',
    range: true,
  });
  const scopeManager = eslintScope.analyze(ast, { ecmaVersion: 2022, sourceType: 'script' });
  return [...new Set(scopeManager.globalScope.through.map((r) => r.identifier.name))];
}

export function assertSelfContained(fnSource) {
  const free = freeIdentifiers(fnSource).filter((name) => !PERMITTED.has(name));
  if (free.length) throw new Error(`dependent identifiers: ${free.join(', ')}`);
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
    getComputedStyle: (el) => window.getComputedStyle(el),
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

function pageEntry(spec, url, viewport) {
  const entry = spec.pages?.[url] || spec.fallback;
  if (!entry) return null;
  if (typeof entry.htmlFor === 'function') return { ...entry, html: entry.htmlFor(url, viewport) };
  if (phoneViewport(viewport) && entry.htmlPhone) return { ...entry, html: entry.htmlPhone };
  if (!phoneViewport(viewport) && entry.htmlDesktop) return { ...entry, html: entry.htmlDesktop };
  return entry;
}

export function vmPlaywright(spec) {
  const exercised = [];
  const visited = [];
  const shots = spec.shots || { calls: [], hidden: [] };
  const makePage = () => {
    let current = null;
    let viewport = { width: 1280, height: 720 };
    const page = {
      async goto(url) {
        visited.push(url);
        const entry = pageEntry(spec, url, viewport);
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
