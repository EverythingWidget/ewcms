// A widget that follows another stores its link and gap, never a row (#56): its row is its
// leader's bottom plus the gap. Moving a leader writes nothing for its followers, Detach saves
// the row it sits at, and a row an old file still holds on a follower is ignored.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/editor/store.js';
import { linkWidget, placeWidget, removeWidget } from '../src/editor/layout-ops.js';
import { rowsOf, settledAreas, widgetVars } from '../src/render/layout/index.js';
import { checkContent } from '../src/render/validate.js';

const F = 'pages/pag-tfol.json';
const text = (id, base, phone) => ({
  id,
  type: 'text',
  layout: { base, ...(phone && { phone }) },
});
// a leader and a chain under it: B 1 row under A, C flush under B, D 2 rows under C
const chain = (stale = false) => [
  text('wdg-aaaa', { col: 1, span: 120, row: 3 }, { col: 1, span: 60, row: 2 }),
  text(
    'wdg-bbbb',
    { col: 1, span: 120, link: { to: 'wdg-aaaa', gap: 1 }, ...(stale && { row: 424 }) },
    { col: 1, span: 60, link: { to: 'wdg-aaaa', gap: 0 }, ...(stale && { row: 99 }) },
  ),
  text('wdg-cccc', { col: 1, span: 120, link: { to: 'wdg-bbbb', gap: 0 }, ...(stale && { row: 80 }) }, {
    col: 1,
    span: 60,
    link: { to: 'wdg-bbbb', gap: 0 },
  }),
  text('wdg-dddd', { col: 1, span: 120, link: { to: 'wdg-cccc', gap: 2 } }, {
    col: 1,
    span: 60,
    link: { to: 'wdg-cccc', gap: 1 },
  }),
];
const load = (widgets) => {
  const store = createStore();
  store.load({
    [F]: { version: 1, kind: 'page', id: 'pag-tfol', sections: [{ id: 'sec-aaaa', widgets }] },
  });
  return store;
};
const widgets = (store) => store.current[F].sections[0].widgets;
const byId = (store, id) => widgets(store).find((w) => w.id === id);
const rowOf = (store, id, phone = false) => settledAreas(widgets(store), phone).get(id).row;
const FOLLOWERS = ['wdg-bbbb', 'wdg-cccc', 'wdg-dddd'];

test('dragging a leader writes no rows for its followers, and leaves the phone as it was', () => {
  const store = load(chain());
  const phoneBefore = Object.fromEntries(widgets(store).map((w) => [w.id, structuredClone(w.layout.phone)]));
  const before = FOLLOWERS.map((id) => rowOf(store, id));
  // the preview's measured rows of the section, as the drag hands them over
  const flow = Object.fromEntries(
    [...settledAreas(widgets(store)).entries()].map(([id, a]) => [id, { ...a }]),
  );
  placeWidget(store, F, 0, 0, { col: 1, span: 120, row: 4 }, undefined, { flow });
  assert.equal(byId(store, 'wdg-aaaa').layout.base.row, 4, 'the leader moved');
  for (const id of FOLLOWERS) {
    assert.equal('row' in byId(store, id).layout.base, false, `${id} has no desktop row`);
    assert.equal('row' in byId(store, id).layout.phone, false, `${id} has no phone row`);
  }
  // they came along: one row down each
  assert.deepEqual(
    FOLLOWERS.map((id) => rowOf(store, id)),
    before.map((r) => r + 1),
  );
  // the phone layout is as it was
  for (const w of widgets(store)) assert.deepEqual(w.layout.phone, phoneBefore[w.id]);
  assert.deepEqual(checkContent(F, store.current[F]), []);
});

test('detach: the follower stays where it is and now has a row; the chain under it follows it', () => {
  const store = load(chain());
  const at = FOLLOWERS.map((id) => rowOf(store, id));
  const j = widgets(store).findIndex((w) => w.id === 'wdg-cccc');
  assert.equal(linkWidget(store, F, 0, j, null), true);
  const c = byId(store, 'wdg-cccc');
  assert.equal('link' in c.layout.base, false);
  assert.equal(c.layout.base.row, at[1], 'it saved the row it sat at');
  assert.deepEqual(
    FOLLOWERS.map((id) => rowOf(store, id)),
    at,
    'nothing moved',
  );
  assert.deepEqual(byId(store, 'wdg-dddd').layout.base.link, { to: 'wdg-cccc', gap: 2 });
  assert.equal('row' in byId(store, 'wdg-dddd').layout.base, false);
  // the same on the phone
  const phoneAt = FOLLOWERS.map((id) => rowOf(store, id, true));
  linkWidget(store, F, 0, widgets(store).findIndex((w) => w.id === 'wdg-bbbb'), null, 0, { phone: true });
  assert.equal(byId(store, 'wdg-bbbb').layout.phone.row, phoneAt[0]);
  assert.deepEqual(
    FOLLOWERS.map((id) => rowOf(store, id, true)),
    phoneAt,
  );
});

test('a stale row on a follower is ignored when it loads, and dropped on the next save', () => {
  const store = load(chain(true));
  // it renders by its link: under A (row 3, 1 row) + gap 1 = row 5, not row 424
  const ws = widgets(store);
  assert.match(widgetVars(ws[1], ws), /--r:5;/);
  assert.match(widgetVars(ws[1], ws), /--mr:\d+;/);
  assert.equal(rowOf(store, 'wdg-bbbb'), 5);
  assert.equal(rowOf(store, 'wdg-cccc'), 6);
  // the section is as tall as its widgets, not as its stale rows (424)
  assert.equal(rowsOf(store.current[F].sections[0]), rowOf(store, 'wdg-dddd'));
  // a save of the section (a drag of the leader) drops the stale rows, desktop and phone
  placeWidget(store, F, 0, 0, { col: 1, span: 120, row: 3 }, undefined, {});
  for (const id of FOLLOWERS) {
    assert.equal('row' in byId(store, id).layout.base, false);
    assert.equal('row' in byId(store, id).layout.phone, false);
  }
  assert.deepEqual(checkContent(F, store.current[F]), []);
});

test('removing a leader frees its followers where they are', () => {
  const store = load(chain());
  const at = rowOf(store, 'wdg-bbbb');
  removeWidget(store, F, 0, 0);
  const b = byId(store, 'wdg-bbbb');
  assert.equal('link' in b.layout.base, false);
  assert.equal(b.layout.base.row, at);
  assert.equal(rowOf(store, 'wdg-bbbb'), at);
});
