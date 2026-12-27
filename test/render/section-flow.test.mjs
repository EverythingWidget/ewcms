import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { renderSections, settledAreas } from '../../src/render/layout/index.js';
import { withEditable } from '../../src/render/helpers.js';

const text = (id, col, span, row) => ({
  id,
  type: 'text',
  body: [{ style: 'paragraph', text: [{ t: id }] }],
  layout: { base: { col, span, ...(row ? { row } : {}) } },
});

const table = (id, col, span) => ({
  id,
  type: 'table',
  look: 'lines',
  rows: [
    [[{ t: 'A' }], [{ t: 'B' }]],
    [[{ t: 'C' }], [{ t: 'D' }]],
  ],
  layout: { base: { col, span } },
});

const htmlOf = (section) =>
  withEditable(false, () => renderSections({}, {}, 'pages/pag-home.json', [section]));

const areaOf = (html, id) => {
  const { document } = parseHTML(`<body>${html}</body>`);
  const node = [...document.querySelectorAll('.wgt')].find((n) => n.textContent.includes(id));
  const style = node?.getAttribute('style') || '';
  const num = (k) => Number(new RegExp(`--${k}:(\\d+)`).exec(style)?.[1]);
  return { col: num('c'), span: num('s'), row: num('r'), style };
};

test('stacked flow renders auto-height widgets without static grid-row and keeps col and span', () => {
  const widgets = [text('wdg-one1', 16, 40), text('wdg-two2', 16, 40), table('wdg-tab3', 16, 88)];
  const html = htmlOf({ id: 'sec-flow', flow: 'stacked', widgets });
  const { document } = parseHTML(`<body>${html}</body>`);
  const section = document.querySelector('section');
  assert.ok(section.classList.contains('sec--stacked'));
  const one = areaOf(html, 'wdg-one1');
  const two = areaOf(html, 'wdg-two2');
  const tab = [...document.querySelectorAll('.wgt--table')][0];
  const tabStyle = tab?.getAttribute('style') || '';
  assert.equal(one.col, 16);
  assert.equal(one.span, 40);
  assert.equal(two.col, 16);
  assert.equal(two.span, 40);
  assert.equal(Number(/--c:(\d+)/.exec(tabStyle)?.[1]), 16);
  assert.equal(Number(/--s:(\d+)/.exec(tabStyle)?.[1]), 88);
  for (const style of [one.style, two.style, tabStyle]) {
    assert.match(style, /--c:/);
    assert.match(style, /--s:/);
    assert.doesNotMatch(style, /grid-row/);
  }
});

test('a section without flow renders with its stored row positions', () => {
  const widgets = [text('wdg-late', 1, 40, 9), text('wdg-early', 50, 40, 1)];
  const areas = settledAreas(widgets);
  assert.equal(areas.get('wdg-late').row, 9);
  assert.equal(areas.get('wdg-early').row, 1);
  const html = htmlOf({ id: 'sec-free', widgets });
  assert.equal(areaOf(html, 'wdg-late').row, 9);
  assert.equal(areaOf(html, 'wdg-early').row, 1);
  const { document } = parseHTML(`<body>${html}</body>`);
  assert.equal(document.querySelector('section').classList.contains('sec--stacked'), false);
});
