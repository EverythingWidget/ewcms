// The overlay's wiring (src/editor/overlay-wiring.js): what the overlay asks the editor to do
// (place, size, rows, select) becomes a change in the store or in the editor's selection.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { createStore } from '../../src/editor/store.js';
import { createOverlayWiring } from '../../src/editor/overlay-wiring.js';
import { MENU_ID } from '../../src/editor/header-menu.js';
import { ui, selectWidgets } from '../../src/editor/svelte/state/ui.svelte.js';
import { fakeBridge } from '../helpers/editor-fakes.mjs';

const P = 'pages/pag-home.json';
const page = () => ({
  version: 1,
  kind: 'page',
  id: 'pag-home',
  sections: [
    {
      id: 'sec-a',
      height: 'custom',
      rows: { min: 20 },
      widgets: [
        {
          id: 'wdg-a',
          type: 'text',
          size: 'rows',
          layout: { base: { col: 1, span: 20, row: 1, rows: 3 } },
        },
        { id: 'wdg-b', type: 'text', layout: { base: { col: 30, span: 20, row: 1, rows: 3 } } },
      ],
    },
  ],
});

// a preview with a header grid of `rows` rows
function previewDoc(rows) {
  const { document } = parseHTML(
    '<html><body><div data-header-grid></div><main data-router-view data-page-file="pages/pag-home.json"></main></body></html>',
  );
  return {
    querySelector: (sel) => document.querySelector(sel),
    defaultView: {
      getComputedStyle: () => ({ gridTemplateRows: '8px '.repeat(rows).trim() }),
    },
  };
}

function setup({ target = { kind: 'page', file: P }, rows = 6 } = {}) {
  const store = createStore();
  store.load({ [P]: page(), 'header.json': { version: 1, header: [] } });
  const bridge = fakeBridge({ doc: previewDoc(rows) });
  ui.target = target;
  selectWidgets([]);
  return { store, ...createOverlayWiring({ store, ui, bridge }) };
}
const widget = (store, j) => store.current[P].sections[0].widgets[j];

beforeEach(() => selectWidgets([]));

test('placing the header menu id moves the header menu, and does nothing on phone', () => {
  const { store, overlay } = setup();
  overlay.onplace(MENU_ID, { col: 20, span: 40, row: 2, rows: 2 });
  assert.deepEqual(store.current['header.json'].menu, { col: 20, span: 40, row: 2, rows: 2 });
  const before = structuredClone(store.current['header.json']);
  overlay.onplace(MENU_ID, { col: 1, span: 10, row: 1, rows: 1 }, { phone: true });
  assert.deepEqual(store.current['header.json'], before);
});

test("onplace for a widget writes its new position to the target's file", () => {
  const { store, overlay } = setup();
  overlay.onplace('wdg-a', { col: 5, span: 20, row: 4, rows: 3 });
  assert.deepEqual(widget(store, 0).layout.base, { col: 5, span: 20, row: 4, rows: 3 });
  assert.deepEqual(widget(store, 1).layout.base, { col: 30, span: 20, row: 1, rows: 3 });
});

test('onsize writes the size (and rows) to the right file', () => {
  const { store, overlay } = setup();
  overlay.onsize('wdg-b', 'rows', 7);
  assert.equal(widget(store, 1).size, 'rows');
  assert.equal(widget(store, 1).layout.base.rows, 7);
  overlay.onsize('wdg-b', 'auto');
  assert.equal(widget(store, 1).size, undefined);
  assert.equal(widget(store, 1).layout.base.rows, undefined);
});

test('onrows changes the row count of the target', () => {
  const { store, overlay } = setup();
  overlay.onrows('sec-a', 30);
  assert.equal(store.current[P].sections[0].rows.min, 30);
});

test('onselect updates the selection the editor shows', () => {
  const { overlay } = setup();
  ui.popup = true;
  overlay.onselect(['wdg-a', 'wdg-b']);
  assert.deepEqual(ui.multi, ['wdg-a', 'wdg-b']);
  assert.equal(ui.popup, false);
  overlay.onselect(['wdg-b']);
  assert.equal(ui.widget, 'wdg-b');
  assert.deepEqual(ui.multi, []);
});
