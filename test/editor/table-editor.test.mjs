import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WIDGET_TYPES } from '../../src/widgets/index.js';
import { widgetFormSchema } from '../../src/editor/forms/schema.js';
import { addCol, addRow, cellBody, moveCol, moveRow, removeCol, removeRow } from '../../src/widgets/table/ops.js';
import { newWidget } from '../../src/render/layout/index.js';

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
