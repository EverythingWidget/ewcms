/** Real rows: uniform rows per section, widgets spanning whole rows, free widgets (src/render/layout/flow.js). */
import { lay } from '../scripts/test-layout.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aspectRows, resolveRows, rowsFor } from '../src/render/layout/flow.js';
import { rowsOf } from '../src/render/layout/index.js';
import { createStore } from '../src/editor/store.js';
import { placeWidget, placePhone, setSection } from '../src/editor/layout-ops.js';

const b = (id, col, span, row, rows, need) => ({ id, col, span, row, rows, need });

test('rowsFor: whole rows, a hair under a row still that row', () => {
  assert.equal(rowsFor(80, 8), 10);
  assert.equal(rowsFor(80.05, 8), 10);
  assert.equal(rowsFor(81, 8), 11);
  assert.equal(rowsFor(0, 8), 1);
  assert.equal(rowsFor(900, 8), 113);
});

test('resolveRows: nothing changes when every widget has the rows it needs', () => {
  const items = [b('a', 1, 12, 1, 10, 10), b('b', 13, 12, 1, 6, null), b('c', 1, 24, 12, 4, 4)];
  assert.deepEqual(resolveRows(items, 20), {
    rows: 20,
    at: { a: { row: 1, rows: 10 }, b: { row: 1, rows: 6 }, c: { row: 12, rows: 4 } },
  });
  assert.deepEqual(resolveRows([], 7), { rows: 7, at: {} });
});

test('resolveRows: free widgets stay where they are when a widget above them grows', () => {
  // a grows by 5: c and d (below it, free) stay; they overlap it now
  const items = [b('a', 1, 12, 1, 10, 15), b('c', 1, 12, 12, 4, 4), b('d', 1, 24, 20, 2, 2)];
  const { rows, at } = resolveRows(items, 21);
  assert.deepEqual(at.a, { row: 1, rows: 15 });
  assert.deepEqual(at.c, { row: 12, rows: 4 });
  assert.deepEqual(at.d, { row: 20, rows: 2 });
  assert.equal(rows, 21);
});

test('section rows: its lowest widget now, plus the empty rows it had below', () => {
  const grow = resolveRows([b('a', 1, 24, 1, 20, 30)], 24); // 4 empty rows below
  assert.equal(grow.rows, 34);
  const shrink = resolveRows([b('a', 1, 24, 1, 20, 12), b('c', 1, 24, 2, 4, 4)], 20);
  assert.equal(shrink.rows, 12);
});

test('sections count every widget by its stored rows (aspect and auto too)', () => {
  const wgt = (size, row, rows) => ({
    id: 'wdg-aaaa',
    type: 'text',
    size,
    layout: { base: { col: 1, span: 24, row, rows } },
  });
  assert.equal(rowsOf({ widgets: [wgt('auto', 3, 40)] }), 42);
  assert.equal(rowsOf({ widgets: [wgt('aspect', 1, 12)] }), 12);
  assert.equal(rowsOf({ rows: 30, widgets: [wgt('aspect', 1, 12)] }), 12); // an old count: ignored
  assert.equal(rowsOf({ widgets: [] }), 1);
});

test("a drag stores where the section's widgets are now (their real rows), one undo step", () => {
  const F = 'pages/pag-tpage.json';
  const pos = (row, rows) => ({ col: 1, span: 24, row, rows });
  const page = {
    sections: [
      {
        id: 'sec-aaaa',
        widgets: [
          lay({ id: 'wdg-aaaa', type: 'text', pos: pos(1, 4) }),
          lay({ id: 'wdg-bbbb', type: 'text', size: 'rows', pos: pos(6, 4) }),
          lay({
            id: 'wdg-cccc',
            type: 'text',
            pos: pos(12, 2),
            phone: { col: 1, span: 12, row: 3, rows: 2 },
          }),
        ],
      },
    ],
  };
  const store = createStore();
  store.load({ [F]: structuredClone(page) });
  // where rows.js showed them (a needs 10 rows now); c is dragged to row 30
  const flow = { 'wdg-aaaa': pos(1, 10), 'wdg-bbbb': pos(12, 4), 'wdg-cccc': pos(18, 2) };
  placeWidget(store, F, 0, 2, pos(30, 2), undefined, { flow });
  const s = store.current[F].sections[0];
  assert.deepEqual(
    s.widgets.map((x) => [x.layout.base.row, x.layout.base.rows]),
    [
      [1, undefined], // auto: its row only (its rows are measured on the page)
      [12, 4],
      [30, undefined],
    ],
  );
  assert.equal(rowsOf(s), 30); // down to its lowest widget (no rows stored)
  assert.equal(s.rows, undefined);
  store.undo();
  assert.deepEqual(store.current[F], page);
  // on the phone: the other widgets' phone rows
  placePhone(
    store,
    F,
    0,
    1,
    { col: 1, span: 12, row: 1, rows: 3 },
    {
      flow: {
        'wdg-aaaa': { col: 1, span: 12, row: 1, rows: 9 },
        'wdg-cccc': { col: 1, span: 12, row: 7, rows: 3 },
      },
    },
  );
  // a widget with a phone area of its own stores its rows now
  assert.deepEqual(store.current[F].sections[0].widgets[2].layout.phone, {
    col: 1,
    span: 12,
    row: 7,
  });
  // the section's first phone edit: the others keep their default stacked places as their own
  assert.deepEqual(store.current[F].sections[0].widgets[0].layout.phone, {
    col: 1,
    span: 60,
    row: 1,
  });
  // a section setting set and removed again
  setSection(store, F, 0, { name: 'Intro' });
  assert.equal(store.current[F].sections[0].name, 'Intro');
  setSection(store, F, 0, { name: undefined });
  assert.equal('name' in store.current[F].sections[0], false);
});

test('aspectRows: an Aspect widget dragged by a corner needs the rows its width × ratio fills (G7)', () => {
  // 328px wide at 3:2 is 218.7px: 33 rows of 6.6875px (not the 30 the pointer reached)
  assert.equal(aspectRows(328, [3, 2], 6.6875), 33);
  assert.equal(aspectRows(268, [3, 2], 6.6875), 27);
  assert.equal(aspectRows(100, [1, 1], 10), 10);
});

// #137: the row watcher (src/client/modules/rows.js) in linkedom: stop() ends its font listening,
// and the measured signal (data-measured, #133) is only for a view that asks for it (dev).
{
  const { parseHTML } = await import('linkedom');
  const { window, document } = parseHTML(`<!doctype html><html><body>
    <main id="view"><section class="sec" style="--rows:10"><div class="wgt wgt--auto" data-widget="a" style="--c:1;--s:24;--r:1"><p>a</p></div></section></main>
  </body></html>`);
  // a plain font set: other test files swap the global Event, which a Node EventTarget refuses
  const fontListeners = {};
  const fonts = {
    addEventListener: (t, fn) => (fontListeners[t] ??= new Set()).add(fn),
    removeEventListener: (t, fn) => fontListeners[t]?.delete(fn),
    dispatch: (t) => {
      for (const fn of [...(fontListeners[t] ?? [])]) fn({ type: t });
    },
  };
  let fontsReady;
  fonts.ready = new Promise((r) => (fontsReady = r));
  Object.defineProperty(document, 'fonts', { value: fonts });
  const frames = new Map();
  let frameId = 0;
  Object.assign(globalThis, {
    window,
    document,
    matchMedia: () => ({ matches: false }),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    requestAnimationFrame: (fn) => (frames.set(++frameId, fn), frameId),
    cancelAnimationFrame: (id) => frames.delete(id),
  });
  window.getComputedStyle = () => ({
    width: '1200px',
    boxSizing: 'border-box',
    paddingLeft: '0',
    paddingRight: '0',
    paddingTop: '0',
    paddingBottom: '0',
    borderLeftWidth: '0',
    borderRightWidth: '0',
    minHeight: 'auto',
    overflowY: 'visible',
    getPropertyValue: () => '',
  });
  const view = document.getElementById('view');
  view.getBoundingClientRect = () => ({ width: 1200 });
  const wgt = view.querySelector('.wgt');
  wgt.getBoundingClientRect = () => ({ height: 50 });
  wgt.scrollHeight = wgt.clientHeight = 0;
  const nextFrame = async () => {
    await new Promise((r) => setTimeout(r, 0));
    const due = [...frames.values()];
    frames.clear();
    for (const fn of due) fn();
  };
  const { watchRows } = await import('../src/client/modules/rows.js');

  test('watchRows: after stop(), a font that finishes loading flows nothing and calls no onchange', async () => {
    let changes = 0;
    const rows = watchRows(view, { onchange: () => changes++, measured: true });
    fontsReady();
    await nextFrame();
    rows.stop();
    changes = 0;
    fonts.dispatch('loadingdone');
    await nextFrame();
    assert.equal(frames.size, 0, 'no flow scheduled');
    assert.equal(changes, 0);
  });

  test('watchRows: the fonts being ready after stop() flows nothing', async () => {
    fonts.ready = new Promise((r) => (fontsReady = r));
    let changes = 0;
    const rows = watchRows(view, { onchange: () => changes++, measured: true });
    rows.stop();
    fontsReady();
    await nextFrame();
    assert.equal(frames.size, 0, 'no flow scheduled');
    assert.equal(changes, 0);
  });

  test('watchRows: without the dev option the view never gets data-measured; with it, after a flow', async () => {
    fonts.ready = Promise.resolve();
    const plain = watchRows(view, {});
    await nextFrame();
    assert.equal(view.hasAttribute('data-measured'), false);
    plain.stop();
    const dev = watchRows(view, { measured: true });
    await nextFrame();
    assert.equal(view.hasAttribute('data-measured'), true);
    dev.stop();
  });
}
