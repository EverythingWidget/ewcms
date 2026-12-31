import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { WIDGET_TYPES } from '../../src/widgets/index.js';
import { widgetFormSchema } from '../../src/editor/forms/schema.js';
import { addCol, addRow, cellBody, moveCol, moveRow, removeCol, removeRow } from '../../src/widgets/table/ops.js';
import { newWidget } from '../../src/render/layout/index.js';
import { createStore } from '../../src/editor/store.js';
import { createOverlayWiring } from '../../src/editor/overlay/overlay-wiring.js';
import { ui, selectWidgets } from '../../src/editor/svelte/state/ui.svelte.js';

test('the editor offers Table among the widgets that can be added', () => {
  assert.equal(WIDGET_TYPES.table?.label, 'Table');
  assert.ok(Object.values(WIDGET_TYPES).some((t) => t.type === 'table' && t.label === 'Table'));
});

test('a new Table starts with look lines, a header row and starter cells', () => {
  const w = newWidget('table', new Set());
  assert.equal(w.look, 'lines');
  assert.equal(w.header, true);
  assert.equal(w.rows.length, 3);
  assert.equal(w.rows[0].length, 2);
});

test('Table settings offer Look, Header row, row count and add buttons', () => {
  const w = { ...newWidget('table', new Set()), id: 'wdg-tb01' };
  const schema = widgetFormSchema(w, ['sections', 0, 'widgets', 0], 'pages/pag-home.json');
  const fields = schema.tabs[0].fields;
  const look = fields.find((f) => f.pointer === '/look');
  const header = fields.find((f) => f.pointer === '/header');
  assert.equal(look?.label, 'Look');
  assert.deepEqual(
    look?.options.map(([v, l]) => [v, l]),
    [
      ['lines', 'Lines'],
      ['grid', 'Grid'],
      ['stripes', 'Stripes'],
    ],
  );
  assert.equal(header?.label, 'Header row');
  assert.equal(header?.type, 'boolean');
  assert.ok(fields.some((f) => f.info === 'table-size'));
  assert.ok(fields.some((f) => f.action === 'add-table-row'));
  assert.ok(fields.some((f) => f.action === 'add-table-column'));
  assert.ok(!fields.some((f) => f.pointer === '/rows'));
});

test('inline cell editing stores a cell as a one-line rich body and back', () => {
  const cell = [{ t: 'Maandag', marks: ['b'] }];
  assert.deepEqual(cellBody(cell), [{ style: 'paragraph', text: cell }]);
});

test('row and column mutations add, remove and reorder the table', () => {
  const start = [
    [[{ t: 'A' }], [{ t: 'B' }]],
    [[{ t: 'C' }], [{ t: 'D' }]],
  ];
  assert.equal(addRow(start).length, 3);
  assert.equal(addCol(start)[0].length, 3);
  assert.deepEqual(removeRow(start, 0), [start[1]]);
  assert.deepEqual(
    removeCol(start, 0).map((row) => row.map((cell) => cell[0].t)),
    [['B'], ['D']],
  );
  assert.deepEqual(
    moveRow(start, 0, 1).map((row) => row[0][0].t),
    ['C', 'A'],
  );
  assert.deepEqual(
    moveCol(start, 0, 1).map((row) => row.map((cell) => cell[0].t)),
    [
      ['B', 'A'],
      ['D', 'C'],
    ],
  );
});

const F = 'pages/pag-home.json';
const TABLE_ROWS = [
  [[{ t: 'A' }], [{ t: 'B' }]],
  [[{ t: 'C' }], [{ t: 'D' }]],
  [[{ t: 'E' }], [{ t: 'F' }]],
];

function box(left, top, width, height) {
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top };
}

test('a selected table shows overlay grips; dragging a row grip reorders the rows', async () => {
  globalThis.window ??= globalThis;
  globalThis.CSS ??= { escape: (s) => String(s) };
  const { createOverlay } = await import('../../src/editor/overlay/overlay.js');
  const w = parseHTML(`<html><body>
    <main data-router-view data-page-file="${F}">
      <section class="sec" data-sec="sec-a">
        <div class="wgt" data-widget="wdg-tb01">
          <div class="table"><div class="table__scroll"><table>
            <thead><tr>
              <th data-table-cell data-row="0" data-col="0">A</th>
              <th data-table-cell data-row="0" data-col="1">B</th>
            </tr></thead>
            <tbody>
              <tr>
                <td data-table-cell data-row="1" data-col="0">C</td>
                <td data-table-cell data-row="1" data-col="1">D</td>
              </tr>
              <tr>
                <td data-table-cell data-row="2" data-col="0">E</td>
                <td data-table-cell data-row="2" data-col="1">F</td>
              </tr>
            </tbody>
          </table></div></div>
        </div>
      </section>
    </main>
  </body></html>`);
  const doc = w.document;
  const win = w.window;
  const rects = new Map();
  const place = (sel, r) => {
    const el = doc.querySelector(sel);
    if (el) rects.set(el, r);
  };
  place('[data-widget]', box(40, 80, 200, 90));
  place('table', box(40, 80, 200, 90));
  place('[data-row="0"][data-col="0"]', box(40, 80, 100, 30));
  place('[data-row="0"][data-col="1"]', box(140, 80, 100, 30));
  place('[data-row="1"][data-col="0"]', box(40, 110, 100, 30));
  place('[data-row="1"][data-col="1"]', box(140, 110, 100, 30));
  place('[data-row="2"][data-col="0"]', box(40, 140, 100, 30));
  place('[data-row="2"][data-col="1"]', box(140, 140, 100, 30));
  win.HTMLElement.prototype.getBoundingClientRect = function () {
    return rects.get(this) || box(0, 0, 0, 0);
  };
  let queued = [];
  Object.assign(win, {
    innerWidth: 1200,
    innerHeight: 800,
    scrollX: 0,
    scrollY: 0,
    requestAnimationFrame: (f) => (queued.push(f), queued.length),
    cancelAnimationFrame: () => {},
    getComputedStyle: () => ({
      overflow: 'visible',
      gridTemplateColumns: '',
      gridTemplateRows: '',
      gridColumnStart: '1',
      gridColumnEnd: '2',
      gridRowStart: '1',
      gridRowEnd: '2',
      getPropertyValue: () => '',
    }),
    ResizeObserver: class {
      observe() {}
    },
    getSelection: () => ({ removeAllRanges() {} }),
  });
  const store = createStore();
  store.load({
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-home',
      sections: [
        {
          id: 'sec-a',
          widgets: [{ id: 'wdg-tb01', type: 'table', look: 'lines', header: true, rows: TABLE_ROWS }],
        },
      ],
    },
  });
  ui.target = { kind: 'page', file: F };
  selectWidgets(['wdg-tb01']);
  const wiring = createOverlayWiring({ store, ui, bridge: { doc } });
  const overlay = createOverlay({
    ui,
    clicks: () => 'arrange',
    widgetOf: wiring.overlay.widgetOf,
    ontable: wiring.overlay.ontable,
    onpick: wiring.overlay.onpick,
  });
  overlay.attach(win);
  const layer = doc.getElementById('__ed-layout').shadowRoot.querySelector('.layer');
  Object.defineProperty(layer, 'isConnected', { get: () => true });
  overlay.kick();
  for (const f of queued.splice(0)) f(16);
  const shadow = doc.getElementById('__ed-layout').shadowRoot;
  assert.equal(shadow.querySelectorAll('[data-table-row]').length, 3);
  assert.equal(shadow.querySelectorAll('[data-table-col]').length, 2);
  const grip = shadow.querySelector('[data-table-row="0"]');
  const down = new win.Event('pointerdown', { bubbles: true });
  Object.assign(down, { button: 0, clientX: 20, clientY: 95 });
  grip.dispatchEvent(down);
  const up = new win.Event('pointerup', { bubbles: true });
  Object.assign(up, { button: 0, clientX: 80, clientY: 155 });
  win.dispatchEvent(up);
  assert.deepEqual(
    store.current[F].sections[0].widgets[0].rows.map((row) => row[0][0].t),
    ['C', 'E', 'A'],
  );
});
