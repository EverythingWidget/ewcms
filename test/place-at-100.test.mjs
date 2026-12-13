// #100 (moved from widget-position-100.browser): typing a widget's place (Column and Row of the
// Layout tab's Position) goes through placeAt. A free widget moves there, one undo step per typed
// value; a typed row on a widget that follows another unlinks it and its own followers stay with
// it; in Phone view only the phone layout changes; a column past the grid is limited to it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStore } from '../src/editor/store.js';
import { placeAt } from '../src/editor/layout-ops.js';
import { COLS, MCOLS, settledAreas } from '../src/render/layout/index.js';
import { checkContent } from '../src/render/validate.js';

const F = 'pages/pag-lyos.json';
const about = () =>
  JSON.parse(readFileSync(new URL('./fixtures/site-b/content/en/pages/pag-lyos.json', import.meta.url), 'utf8'));
const load = () => {
  const store = createStore();
  store.load({ [F]: about() });
  return store;
};
const widgets = (store) => store.current[F].sections[0].widgets;
const indexOf = (store, id) => widgets(store).findIndex((w) => w.id === id);
const layoutOf = (store, id) => widgets(store)[indexOf(store, id)].layout;
const shown = (store, id, phone = false) => settledAreas(widgets(store), phone).get(id);

// what the Position fields do: the same key for both fields, so a pause under a second is one step
let now = Date.now();
const realNow = Date.now;
const type = (store, id, place, phone = false) => {
  now += 1200; // past the undo grouping window: each typed value is its own step
  Date.now = () => now;
  try {
    return placeAt(store, F, 0, indexOf(store, id), place, { phone, key: `position:${F}#${id}` });
  } finally {
    Date.now = realNow;
  }
};

test('typing Column 2 and Row 5 on a free widget puts it there, and Undo puts each back', () => {
  const store = load();
  const id = 'wdg-ab7l';
  const before = { ...shown(store, id) };
  type(store, id, { col: 2 });
  type(store, id, { row: 5 });
  assert.equal(shown(store, id).col, 2);
  assert.equal(shown(store, id).row, 5);
  assert.equal(store.undo(), true);
  assert.equal(shown(store, id).row, before.row, 'one Undo puts the row back');
  assert.equal(shown(store, id).col, 2);
  assert.equal(store.undo(), true);
  assert.equal(shown(store, id).col, before.col, 'the next Undo puts the column back');
  assert.equal(shown(store, id).row, before.row);
  assert.deepEqual(checkContent(F, store.current[F]), []);
});

test('typing a row on a linked widget unlinks it, puts it at that row, and its followers stay with it', () => {
  const store = load();
  const lead = 'wdg-ab0h';
  const follower = 'wdg-ab1t';
  const before = { ...shown(store, lead) };
  const followerBefore = { ...shown(store, follower) };
  assert.equal(layoutOf(store, lead).base.link.to, 'wdg-ab7l');
  const target = before.row + 14;
  type(store, lead, { row: target });
  assert.equal(layoutOf(store, lead).base.link, undefined, 'unlinked');
  assert.equal(shown(store, lead).row, target, 'at the typed row');
  assert.deepEqual(layoutOf(store, follower).base.link, { to: lead, gap: 3 }, 'its follower still follows it');
  assert.equal(shown(store, follower).row - followerBefore.row, target - before.row, 'and moved with it');
  assert.deepEqual(checkContent(F, store.current[F]), []);
  store.undo();
  assert.deepEqual(layoutOf(store, lead).base.link, { to: 'wdg-ab7l', gap: 2 }, 'Undo links it again');
  assert.equal(shown(store, lead).row, before.row);
});

test('a typed column alone keeps a widget linked to its leader', () => {
  const store = load();
  const lead = 'wdg-ab0h';
  const before = { ...shown(store, lead) };
  type(store, lead, { col: 70 });
  assert.equal(shown(store, lead).col, 70);
  assert.equal(shown(store, lead).row, before.row);
  assert.deepEqual(layoutOf(store, lead).base.link, { to: 'wdg-ab7l', gap: 2 });
});

test('in Phone view the fields change only the phone layout', () => {
  const store = load();
  const id = 'wdg-ab3f';
  const desktop = structuredClone(layoutOf(store, id).base);
  const deskShown = { ...shown(store, id) };
  const phoneShown = shown(store, id, true);
  type(store, id, { col: 5 }, true);
  type(store, id, { row: phoneShown.row + 20 }, true);
  assert.equal(shown(store, id, true).col, 5, 'phone column changed');
  assert.equal(shown(store, id, true).row, phoneShown.row + 20, 'phone row changed');
  assert.equal(layoutOf(store, id).phone.col, 5);
  assert.deepEqual(layoutOf(store, id).base, desktop, 'the desktop layout is untouched');
  assert.equal(layoutOf(store, id).base.col, 92);
  assert.deepEqual(layoutOf(store, id).base.link, { to: 'wdg-ab1t', gap: 3 }, 'desktop link unchanged');
  assert.deepEqual({ ...shown(store, id) }, deskShown, 'desktop shows the same place');
  assert.deepEqual(checkContent(F, store.current[F]), []);
});

test('a column past the grid is limited to the last column that fits the widget', () => {
  const store = load();
  const id = 'wdg-ab7l';
  const span = shown(store, id).span;
  type(store, id, { col: 200 });
  assert.equal(shown(store, id).col, COLS - span + 1);
  const phoneSpan = shown(store, id, true).span;
  type(store, id, { col: 200 }, true);
  assert.equal(shown(store, id, true).col, MCOLS - phoneSpan + 1);
});

// #134: placeAt takes a width (`span`) next to col and row.
test('Width 80 on a widget at Column 60 moves it left to Column 41 so it stays on the 120-column grid', () => {
  const store = load();
  const id = 'wdg-ab7l';
  assert.equal(shown(store, id).col, 60);
  type(store, id, { span: 80 });
  assert.equal(shown(store, id).span, 80);
  assert.equal(shown(store, id).col, 41);
  assert.deepEqual(checkContent(F, store.current[F]), []);
});

test('a Width typed in Phone view writes only the phone value, and creates the phone area when there is none', () => {
  const store = load();
  const id = 'wdg-wrvr';
  const desktop = structuredClone(layoutOf(store, id).base);
  type(store, id, { span: 30 }, true);
  assert.equal(layoutOf(store, id).phone.span, 30);
  assert.equal(shown(store, id, true).span, 30);
  assert.deepEqual(layoutOf(store, id).base, desktop, 'the desktop layout is untouched');

  // a widget with a desktop layout but no phone area: typing a Phone width creates layout.phone
  const plain = load();
  const w = widgets(plain)[indexOf(plain, id)];
  delete w.layout.phone;
  const base = structuredClone(w.layout.base);
  type(plain, id, { span: 25 }, true);
  assert.equal(layoutOf(plain, id).phone?.span, 25, 'the phone area is created with the typed width');
  assert.deepEqual(layoutOf(plain, id).base, base, 'desktop untouched');
  assert.deepEqual(checkContent(F, plain.current[F]), []);
  assert.deepEqual(checkContent(F, store.current[F]), []);
});

test('changing the Width of a following widget keeps it following', () => {
  const store = load();
  const id = 'wdg-ab0h';
  const before = { ...shown(store, id) };
  type(store, id, { span: 30 });
  assert.equal(shown(store, id).span, 30);
  assert.deepEqual(layoutOf(store, id).base.link, { to: 'wdg-ab7l', gap: 2 });
  assert.equal(shown(store, id).row, before.row);
  assert.deepEqual(checkContent(F, store.current[F]), []);
});

test('a Width stays between 1 and the column count', () => {
  const store = load();
  const id = 'wdg-ab7l';
  type(store, id, { span: 0 });
  assert.equal(shown(store, id).span, 1);
  type(store, id, { span: 500 });
  assert.equal(shown(store, id).span, COLS);
  assert.equal(shown(store, id).col, 1);
  type(store, id, { span: 0 }, true);
  assert.equal(shown(store, id, true).span, 1);
  type(store, id, { span: 500 }, true);
  assert.equal(shown(store, id, true).span, MCOLS);
  assert.deepEqual(checkContent(F, store.current[F]), []);
});
