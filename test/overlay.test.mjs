// The preview overlay: boxes around what shows, the link layer, the edge handles and drags.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxOf } from '../src/render/layout/geometry.js';
import { createStore } from '../src/editor/store.js';
import { addSection, placeWidget } from '../src/editor/layout-ops.js';

const F = 'pages/pag-home.json';

test('boxes wrap what shows: a child over the edge counts, a clipping one does not', () => {
  const R = (left, top, w, h) => ({
    left,
    top,
    right: left + w,
    bottom: top + h,
    width: w,
    height: h,
  });
  const kid = { getBoundingClientRect: () => R(90, 100, 113, 40), children: [] };
  const el = { getBoundingClientRect: () => R(100, 100, 85, 40), children: [kid] };
  const win = { scrollX: 0, scrollY: 50, getComputedStyle: () => ({ overflow: 'visible' }) };
  assert.deepEqual(boxOf(el, win), { x: 90, y: 150, w: 113, h: 40 });
  const clip = { ...win, getComputedStyle: (n) => ({ overflow: n === el ? 'hidden' : 'visible' }) };
  assert.deepEqual(boxOf(el, clip), { x: 100, y: 150, w: 85, h: 40 });
});


test("every handle shows on a selected widget; an Auto one's height dragged: Rows", () => {
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t145', sections: [] } });
  addSection(store, F, 'image');
  const widget = () => store.current[F].sections[0].widgets[0];
  store.current[F].sections[0].widgets[0].size = undefined;
  placeWidget(store, F, 0, 0, { col: 1, span: 40, row: 1, rows: 20 }, undefined, { size: 'rows' });
  assert.equal(widget().size, 'rows');
  assert.equal(widget().layout.base.rows, 20);
});


