import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { onGrid, template } from '../helpers/grid-helper.mjs';
import { createStore } from '../../src/editor/store.js';
import { linkWidget, placePhone, placeWidget, setSectionRows } from '../../src/editor/overlay/layout-ops.js';
import { addAt } from '../../src/editor/lib/item-template.js';
import { flowAreas } from '../../src/render/layout/geometry.js';
import { checkContent } from '../../src/render/check/validate.js';

const T = 'templates/tpl-ab12.json';
const tpl = (section = {}) =>
  template({
    name: 'Card',
    section,
    widgets: onGrid([
      { type: 'image', role: 'image', src: [{ property: 'cover' }] },
      { type: 'text', role: 'title', body: [{ style: 'heading', text: [{ property: 'title' }] }] },
      { type: 'text', role: 'facts', body: [{ style: 'label', text: [{ property: 'place' }] }] },
    ]),
  });
const storeOf = (data) => {
  const store = createStore();
  store.load({ [T]: data });
  return store;
};
const widgets = (store) => store.current[T].sections[0].widgets;

test('flowAreas: an item template item passes its own widget elements and ids', () => {
  const { document } = parseHTML(
    '<div class="sec sec--item"><div data-tw="wdg-a" style="--fr:3;--frs:4"></div>' +
      '<div data-tw="wdg-b"></div><div class="sec sec--item"><div data-tw="wdg-x"></div></div></div>',
  );
  const sec = document.querySelector('.sec--item');
  const els = [...sec.children].filter((n) => n.matches('[data-tw]'));
  const model = {
    'wdg-a': { layout: { base: { col: 1, span: 60, row: 1 } } },
    'wdg-b': { layout: { base: { col: 61, span: 60, row: 2, rows: 5 } }, size: 'rows' },
  };
  const flow = flowAreas(
    sec,
    false,
    (id) => model[id],
    els,
    (el) => el.dataset.tw,
  );
  assert.deepEqual(Object.keys(flow), ['wdg-a', 'wdg-b']);
  assert.deepEqual(flow['wdg-a'], { col: 1, span: 60, row: 3, rows: 4 });
  assert.equal(flow['wdg-b'].col, 61);
});

test('a template widget placed on the desktop grid: its file, one section, nothing more', () => {
  const store = storeOf(tpl());
  placeWidget(store, T, 0, 0, { col: 61, span: 60, row: 1, rows: 30 });
  const w = widgets(store)[0];
  assert.deepEqual({ col: w.layout.base.col, span: w.layout.base.span }, { col: 61, span: 60 });
  assert.deepEqual(checkContent(T, store.current[T]), []);
  linkWidget(store, T, 0, 2, 'wdg-g001', 4);
  assert.deepEqual(widgets(store)[2].layout.base.link, { to: 'wdg-g001', gap: 4 });
  assert.deepEqual(checkContent(T, store.current[T]), []);
});

test("a template's phone edit: its widgets keep their desktop area halved, no phone rows of its own", () => {
  const store = storeOf(tpl({ height: 'custom', rows: { min: 40 } }));
  const before = widgets(store).map((w) => structuredClone(w.layout.base));
  placePhone(store, T, 0, 1, { col: 1, span: 30, row: 2, rows: 4 });
  const ws = widgets(store);
  const half = (b) => ({
    col: Math.floor((b.col - 1) / 2) + 1,
    span: Math.ceil((b.col + b.span - 1) / 2) - Math.floor((b.col - 1) / 2),
  });
  assert.deepEqual({ col: ws[0].layout.phone.col, span: ws[0].layout.phone.span }, half(before[0]));
  assert.equal(ws[2].layout.phone.link.to, 'wdg-g002');
  assert.equal(ws[1].layout.phone.span, 30);
  const s = store.current[T].sections[0];
  assert.equal(s.phone, undefined);
  assert.deepEqual(checkContent(T, store.current[T]), []);
  placePhone(store, T, 0, 0, { col: 1, span: 60, row: 1, rows: 4 }, { rows: 30 });
  assert.equal(store.current[T].sections[0].rows.min, 60);
  assert.equal(store.current[T].sections[0].phone, undefined);
  assert.equal(setSectionRows(store, T, 0, 70), true);
  assert.equal(store.current[T].sections[0].rows.min, 70);
});

test('Add widget: on the grid, following the lowest widget the preview shows', () => {
  const ws = tpl().sections[0].widgets;
  assert.equal(addAt(ws, { type: 'text', body: [] }).at(-1).layout.base.link.to, 'wdg-g003');
  const shown = {
    'wdg-g001': { row: 1, rows: 90 },
    'wdg-g002': { row: 4, rows: 6 },
    'wdg-g003': { row: 12, rows: 3 },
  };
  const next = addAt(ws, { type: 'text', body: [] }, shown);
  assert.equal(next.at(-1).layout.base.link.to, 'wdg-g001');
  assert.equal(next.at(-1).layout.base.span, 120);
});

test("a template's Text has one line: a second one is refused", () => {
  const data = tpl();
  assert.deepEqual(checkContent(T, data), []);
  data.sections[0].widgets[1].body.push({ style: 'paragraph', text: [{ property: 'body' }] });
  assert.match(
    checkContent(T, data).join('\n'),
    /a template's Text has one line \(this one has 2\)/,
  );
});

test('a reload of the preview: the loop starts again, the text sizes skip a document gone', async () => {
  const { textSizes } = await import('../../src/editor/lib/small-text.js');
  const gone = { querySelectorAll: () => [{}], defaultView: null };
  assert.deepEqual(textSizes(gone), {});
});

test("a clickable template item's widgets are found by the pointer's position", async () => {
  const { templateHit } = await import('../../src/editor/lib/template-hit.js');
  const { document } = parseHTML(
    '<div data-widget="wdg-tplp"><div class="list__items"><a class="li li--template" href="/x/">' +
      '<div class="sec sec--item"><div data-tw="wdg-pho"></div><div data-tw="wdg-nam"></div>' +
      '<div data-tw="wdg-met" style="--z:2"></div><div data-tw="wdg-gone" hidden></div></div></a></div></div>' +
      '<header id="hdr"></header>',
  );
  const box = (left, top, width, height) => () => ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  });
  const $ = (s) => document.querySelector(s);
  const sec = $('.sec--item');
  sec.getBoundingClientRect = box(100, 0, 300, 600);
  $('[data-tw="wdg-pho"]').getBoundingClientRect = box(100, 0, 300, 400);
  $('[data-tw="wdg-nam"]').getBoundingClientRect = box(100, 380, 300, 120);
  $('[data-tw="wdg-met"]').getBoundingClientRect = box(100, 480, 300, 40);
  $('[data-tw="wdg-gone"]').getBoundingClientRect = box(100, 0, 300, 600);
  const ws = [...sec.children];
  const list = $('.list__items');
  const id = (el) => el?.dataset?.tw ?? el?.className;
  assert.equal(id(templateHit(list, sec, 200, 100, ws)), 'wdg-pho');
  assert.equal(id(templateHit(list, sec, 200, 390, ws)), 'wdg-nam');
  assert.equal(id(templateHit(list, sec, 200, 490, ws)), 'wdg-met');
  assert.equal(templateHit(list, sec, 200, 560, ws), sec);
  assert.equal(templateHit(list, sec, 50, 100, ws), list);
  const pho = $('[data-tw="wdg-pho"]');
  assert.equal(templateHit(pho, sec, 200, 450, ws), pho);
  assert.equal(templateHit($('#hdr'), sec, 200, 100, ws), $('#hdr'));
  assert.equal(templateHit(list, null, 200, 100, ws), list);
});
