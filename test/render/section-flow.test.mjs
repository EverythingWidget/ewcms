import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { renderSections, settledAreas } from '../../src/render/layout/index.js';
import { withEditable } from '../../src/render/helpers.js';

const text = (id, col, span, row) => ({
  id,
  type: 'text',
  body: [{ style: 'paragraph', text: [{ t: id }] }],
  size: 'rows',
  layout: { base: { col, span, ...(row ? { row } : {}), rows: 4 } },
});

const htmlOf = (section) =>
  withEditable(false, () => renderSections({}, {}, 'pages/pag-home.json', [section]));

const areaOf = (html, id) => {
  const { document } = parseHTML(`<body>${html}</body>`);
  const node = [...document.querySelectorAll('.wgt--text')].find((n) => n.textContent.includes(id));
  const style = node?.getAttribute('style') || '';
  const num = (k) => Number(new RegExp(`--${k}:(\\d+)`).exec(style)?.[1]);
  return { col: num('c'), span: num('s'), row: num('r') };
};

test('stacked flow places widgets top to bottom in widgets order and keeps col and span', () => {
  const widgets = [text('wdg-one1', 16, 40), text('wdg-two2', 16, 40), text('wdg-side', 60, 40)];
  const areas = settledAreas(widgets, false, true, 'stacked');
  assert.equal(areas.get('wdg-one1').row, 1);
  assert.ok(areas.get('wdg-two2').row > areas.get('wdg-one1').row);
  assert.equal(areas.get('wdg-side').row, 1);
  assert.equal(areas.get('wdg-one1').col, 16);
  assert.equal(areas.get('wdg-one1').span, 40);
  assert.equal(areas.get('wdg-side').col, 60);
  assert.equal(areas.get('wdg-side').span, 40);

  const html = htmlOf({ id: 'sec-flow', flow: 'stacked', widgets });
  const one = areaOf(html, 'wdg-one1');
  const two = areaOf(html, 'wdg-two2');
  const side = areaOf(html, 'wdg-side');
  assert.equal(one.col, 16);
  assert.equal(one.span, 40);
  assert.equal(two.col, 16);
  assert.equal(side.col, 60);
  assert.ok(two.row > one.row);
  assert.equal(side.row, one.row);
});

test('a section without flow renders with its stored row positions', () => {
  const widgets = [text('wdg-late', 1, 40, 9), text('wdg-early', 50, 40, 1)];
  const areas = settledAreas(widgets);
  assert.equal(areas.get('wdg-late').row, 9);
  assert.equal(areas.get('wdg-early').row, 1);
  const html = htmlOf({ id: 'sec-free', widgets });
  assert.equal(areaOf(html, 'wdg-late').row, 9);
  assert.equal(areaOf(html, 'wdg-early').row, 1);
});
