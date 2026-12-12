// A widget that follows another stores its link and gap, never a row (#56): its row is its
// leader's bottom plus the gap. Moving a leader writes nothing for its followers, Detach saves
// the row it sits at, and a row an old file still holds on a follower is ignored.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStore } from '../src/editor/store.js';
import { linkWidget, placeWidget, removeWidget, removeWidgets } from '../src/editor/layout-ops.js';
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

// #101 (moved from delete-jump-101.browser): deleting never moves another widget, in either view.
// The About section of fixture site-b; `shown` hands the
// editor the rows the preview shows, for Desktop and for Phone, whichever view is open.
const aboutWidgets = () => {
  const page = JSON.parse(
    readFileSync(new URL('./fixtures/site-b/content/en/pages/pag-lyos.json', import.meta.url), 'utf8'),
  );
  return page.sections[0].widgets;
};
// the preview shows every widget a few rows lower than its stored heights settle them
const shownOf = (store, phone) =>
  Object.fromEntries(
    [...settledAreas(widgets(store), phone).entries()].map(([id, a]) => [id, { row: a.row + (phone ? 2 : 3), rows: a.rows }]),
  );
const rowsIn = (store, phone) =>
  Object.fromEntries([...settledAreas(widgets(store), phone).entries()].map(([id, a]) => [id, a.row]));

const CASES = [
  ['a leader', ['wdg-ab0h']],
  ['two selected widgets, one following the other', ['wdg-ab0h', 'wdg-ab1t']],
  ['a widget in the middle of a chain', ['wdg-ab1t']],
];
for (const [name, gone] of CASES) {
  test(`deleting ${name}: every remaining widget stays where it was shown, on Desktop and on Phone`, () => {
    const store = load(aboutWidgets());
    const shown = { shown: shownOf(store, false), shownPhone: shownOf(store, true) };
    const desktop = rowsIn(store, false);
    const beforeLayout = Object.fromEntries(widgets(store).map((w) => [w.id, structuredClone(w.layout)]));
    if (gone.length === 1) removeWidget(store, F, 0, widgets(store).findIndex((w) => w.id === gone[0]), shown);
    else removeWidgets(store, F, 0, gone, shown);
    for (const id of Object.keys(desktop)) {
      if (gone.includes(id)) {
        assert.equal(byId(store, id), undefined, `${id} is deleted`);
        continue;
      }
      // the editor stores what keeps it still: a freed follower the row the preview shows (no
      // link), every other widget its link and place as they were
      for (const [view, shownRows] of [['base', shown.shown], ['phone', shown.shownPhone]]) {
        const was = beforeLayout[id][view];
        const now = byId(store, id).layout[view];
        const freed = gone.includes(was.link?.to);
        assert.equal(now.link?.to, freed ? undefined : was.link?.to, `${id} link (${view})`);
        assert.equal(now.col, was.col, `${id} column (${view})`);
        if (freed) assert.equal(now.row, shownRows[id].row, `${id} stays at its shown row (${view})`);
        else if (!was.link) assert.equal(now.row, was.row, `${id} row (${view})`);
      }
    }
    assert.deepEqual(checkContent(F, store.current[F]), []);
  });
}

test('a follower freed by a delete takes the row the preview shows, not the row it was stored at', () => {
  const store = load(aboutWidgets());
  const stored = rowsIn(store, false)['wdg-ab1t'];
  const shown = { shown: { 'wdg-ab1t': { row: stored + 7, rows: 9 } }, shownPhone: { 'wdg-ab1t': { row: 31, rows: 9 } } };
  removeWidget(store, F, 0, widgets(store).findIndex((w) => w.id === 'wdg-ab0h'), shown);
  const freed = byId(store, 'wdg-ab1t').layout;
  assert.equal(freed.base.row, stored + 7);
  assert.equal(freed.base.link, undefined);
  assert.equal(freed.phone.row, 31);
});

test('Undo of a delete brings the widget back and its follower is linked to it again', () => {
  const store = load(aboutWidgets());
  const before = structuredClone(widgets(store));
  const shown = { shown: shownOf(store, false), shownPhone: shownOf(store, true) };
  removeWidget(store, F, 0, widgets(store).findIndex((w) => w.id === 'wdg-ab0h'), shown);
  assert.equal(byId(store, 'wdg-ab0h'), undefined);
  assert.equal(store.undo(), true);
  assert.ok(byId(store, 'wdg-ab0h'), 'the widget is back');
  assert.deepEqual(byId(store, 'wdg-ab1t').layout.base.link, { to: 'wdg-ab0h', gap: 3 });
  assert.deepEqual(widgets(store), before);
});
