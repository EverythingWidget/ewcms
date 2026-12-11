// The Aspect popup's ratios: one list (ASPECT_PRESETS, src/render/layout/index.js), the popup mounted
// for real (WidgetLayout, a real store): it offers every preset, a pick is stored as "w:h" and
// sizes the widget, and no other source file keeps a copy of the list.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ASPECTS, ASPECT_PRESETS, ratioOf } from '../src/render/layout/index.js';
import { createStore } from '../src/editor/store.js';
import { addSection, addWidget, setWidget } from '../src/editor/layout-ops.js';
import { ratioShape } from '../src/editor/lib/ratio-shape.js';
import { popoverTarget } from '../src/editor/svelte/controls/popover-side.js';
import { cleanup, document, load, window } from './helpers/dom.mjs';

const VALUES = ['1:1', '4:5', '5:4', '3:4', '4:3', '2:3', '3:2', '9:16', '16:9', '21:9'];

test('the presets: ten ratios, a portrait before its landscape twin, each a valid ratio', () => {
  assert.deepEqual(ASPECTS, VALUES);
  assert.deepEqual(
    ASPECT_PRESETS.map((p) => p.kind),
    [
      'square',
      'portrait',
      'landscape',
      'portrait',
      'landscape',
      'portrait',
      'landscape',
      'portrait',
      'landscape',
      'ultrawide',
    ],
  );
  for (const { value, kind } of ASPECT_PRESETS) {
    const [w, h] = ratioOf(value);
    const shape = w === h ? 'square' : w / h > 2 ? 'ultrawide' : w < h ? 'portrait' : 'landscape';
    assert.equal(kind, shape, value);
  }
});

test('ratioShape: the ratio fitted in the 24px box, centred', () => {
  assert.deepEqual(ratioShape('1:1'), { x: 1, y: 1, w: 22, h: 22 });
  assert.deepEqual(ratioShape('4:3'), { x: 1, y: 4, w: 22, h: 16.5 });
  assert.deepEqual(ratioShape('9:16'), { x: 6, y: 1, w: 12.5, h: 22 });
  assert.equal(ratioShape('wide'), null);
  for (const v of VALUES) {
    const s = ratioShape(v);
    assert.ok(s.x >= 0 && s.y >= 0 && s.x + s.w <= 24 && s.y + s.h <= 24, v);
  }
});

test('popoverTarget: the icon under a tip, the whole trigger when asked or without an icon', () => {
  const trigger = { top: 0, bottom: 32 };
  const icon = { top: 8, bottom: 24 };
  assert.equal(popoverTarget({ trigger, icon }), icon);
  assert.equal(popoverTarget({ trigger, icon, whole: true }), trigger);
  assert.equal(popoverTarget({ trigger, icon: null }), trigger);
});

let mount;
let flushSync;
let WidgetLayout;
before(async () => {
  ({ Component: WidgetLayout, mount, flushSync } = await load('widgets/WidgetLayout.svelte'));
  // (linkedom has no layout: the Popover's placement reads a window size and boxes)
  Object.assign(globalThis, {
    innerWidth: 1024,
    innerHeight: 768,
    addEventListener: () => {},
    removeEventListener: () => {},
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  });
  window.Element.prototype.getBoundingClientRect = () => ({
    left: 0,
    right: 100,
    top: 0,
    bottom: 20,
    width: 100,
    height: 20,
  });
});
after(cleanup);

function setup() {
  const F = 'pages/pag-home.json';
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t010', sections: [] } });
  addSection(store, F);
  addWidget(store, F, 0, 'text');
  setWidget(store, F, 0, 0, { size: 'aspect', aspect: '4:5' });
  const target = document.createElement('div');
  document.body.append(target);
  const widget = () => store.current[F].sections[0].widgets[0];
  const live = { store, get: (f, p) => store.get(f, p), changed: () => false };
  const props = { live, bridge: { doc: null }, file: F, at: 0, j: 0, id: widget().id };
  const app = mount(WidgetLayout, { target, props: { ...props, widget: widget() } });
  return { target, store, widget, props, app };
}

test('the Aspect popup offers every preset; picking 4:3 stores it and sizes the widget 4:3', () => {
  const { target, widget } = setup();
  const aspectBtn = [...target.querySelectorAll('button')].find((b) =>
    /Aspect/.test(b.textContent),
  );
  aspectBtn.click();
  flushSync();
  const group = document.querySelector('.widget-layout__ratios');
  const shown = [...group.querySelectorAll('button')].map((b) => b.textContent.trim());
  assert.deepEqual(shown, VALUES);
  assert.ok(group.querySelector('svg rect'), 'each button draws its shape');
  const pick = [...group.querySelectorAll('button')].find((b) => b.textContent.trim() === '4:3');
  assert.equal(pick.getAttribute('aria-label') ?? pick.title, 'Landscape 4:3');
  pick.click();
  flushSync();
  assert.equal(widget().aspect, '4:3');
  assert.deepEqual(ratioOf(widget().aspect), [4, 3]);
  assert.equal(widget().size, 'aspect');
});

// the list lives in one module: no other source file (or the README) copies it
function sources(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === 'node_modules' ? [] : sources(p);
    return /\.(js|mjs|svelte|md|scss)$/.test(f) ? [p] : [];
  });
}

test('no second copy of the preset list outside src/render/layout/index.js', () => {
  const ratio = '[\'"]?\\d+(?:\\.\\d+)?:\\d+(?:\\.\\d+)?[\'"]?';
  const array = new RegExp(`\\[\\s*${ratio}(?:\\s*,\\s*${ratio}){2,}`);
  const joined = /\b1:1[ ,]+4:5\b|\b4:5[ ,]+5:4\b/;
  const files = [...sources('src'), 'README.md', ...sources('docs')];
  const copies = files.filter((f) => {
    if (f === join('src', 'render', 'layout', 'index.js')) return false;
    const text = readFileSync(f, 'utf8');
    return array.test(text) || joined.test(text);
  });
  assert.deepEqual(copies, []);
});
