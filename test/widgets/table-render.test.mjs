import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { BUILTIN_WIDGETS, widgetType } from '../../src/widgets/index.js';
import { table } from '../../src/widgets/table/index.js';
import { newSection, newWidget, renderSections } from '../../src/render/layout/index.js';
import { setEditable } from '../../src/render/helpers.js';

const SAMPLE = {
  look: 'lines',
  header: true,
  rows: [
    [[{ t: 'Dag' }], [{ t: 'Tijd' }]],
    [[{ t: 'Maandag', marks: ['b'] }], [{ t: '08:15 - 17:00' }]],
    [
      [{ t: 'Dinsdag', marks: ['b'] }],
      [{ t: 'Site', link: { href: 'https://example.com' } }],
    ],
  ],
};

const pageOf = (widget) => {
  const ids = new Set();
  const w = { ...newWidget('table', ids), ...widget };
  return {
    version: 1,
    kind: 'page',
    id: 'pag-tb01',
    sections: [newSection(ids, [w])],
  };
};

const render = (widget, editable = false) => {
  const doc = pageOf(widget);
  const route = { id: 'pag-tb01', path: '/', page: 'page', title: '' };
  setEditable(editable);
  try {
    return renderSections({ routes: [route], sources: {} }, route, 'pages/pag-tb01.json', doc.sections);
  } finally {
    setEditable(false);
  }
};

const tableOf = (html) => parseHTML(`<main>${html}</main>`).document.querySelector('table');

test('table is a built-in widget', () => {
  assert.ok(BUILTIN_WIDGETS.includes(table));
  assert.equal(widgetType('table'), table);
  assert.equal(table.label, 'Table');
});

test('a table widget renders a table with one row per row and one cell per cell', () => {
  const el = tableOf(render(SAMPLE));
  assert.ok(el);
  assert.equal(el.querySelectorAll('tr').length, 3);
  assert.equal(el.querySelectorAll('th, td').length, 6);
});

test('header true renders th on the first row and td after; without it every cell is td', () => {
  const headed = tableOf(render(SAMPLE));
  assert.equal(headed.querySelectorAll('thead th').length, 2);
  assert.equal(headed.querySelectorAll('tbody td').length, 4);
  assert.equal(headed.querySelectorAll('tbody th').length, 0);
  const plain = tableOf(render({ ...SAMPLE, header: false }));
  assert.equal(plain.querySelectorAll('th').length, 0);
  assert.equal(plain.querySelectorAll('td').length, 6);
});

test('look lines, grid and stripes land on the table', () => {
  for (const look of ['lines', 'grid', 'stripes']) {
    const html = render({ ...SAMPLE, look });
    assert.match(html, new RegExp(`table--${look}`));
  }
  assert.match(render({ ...SAMPLE, look: undefined }), /table--lines/);
});

test('bold marks render strong and links render underlined anchors', () => {
  const el = tableOf(render(SAMPLE));
  assert.equal(el.querySelector('strong')?.textContent, 'Maandag');
  const link = el.querySelector('a');
  assert.equal(link?.getAttribute('href'), 'https://example.com');
  assert.equal(link?.textContent, 'Site');
});

test('the editor marks each cell for inline rich editing', () => {
  const html = render(SAMPLE, true);
  const cells = parseHTML(`<main>${html}</main>`).document.querySelectorAll('[data-table-cell]');
  assert.equal(cells.length, 6);
  assert.equal(cells[0].dataset.editType, 'rich');
  assert.ok(cells[0].hasAttribute('data-edit-inline'));
  assert.equal(cells[0].dataset.row, '0');
  assert.equal(cells[0].dataset.col, '0');
});

test('an editable table renders no button and no table chrome', () => {
  const html = render(SAMPLE, true);
  const doc = parseHTML(`<main>${html}</main>`).document;
  assert.equal(doc.querySelectorAll('button').length, 0);
  assert.equal(doc.querySelector('.table__chrome'), null);
});
