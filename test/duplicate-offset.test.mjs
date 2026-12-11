// A duplicated widget lands slightly offset from the original (2 cells right and down, or
// left at the right edge), stays selected, and does not move the others (F34, F43, F45).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStore } from '../src/editor/store.js';
import {
  addSection,
  addWidget,
  duplicateWidget,
  duplicateWidgets,
  DUP_SHIFT,
  placeWidget,
  shiftCol,
} from '../src/editor/layout-ops.js';
import { COLS, MCOLS, baseOf, phoneOf, settledAreas } from '../src/render/layout/index.js';

const F = 'pages/pag-home.json';
const fresh = () => {
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t045', sections: [] } });
  addSection(store, F);
  return store;
};
const sec = (store) => store.current[F].sections[0];
const byId = (store, id) => sec(store).widgets.find((w) => w.id === id);
// a widget placed at a row of its own is free: addWidget's follow link goes unless `base` brings one
const place = (store, id, base, phone) => {
  const w = byId(store, id);
  const { link: _was, ...kept } = baseOf(w); // eslint-disable-line no-unused-vars
  w.layout = { ...(w.layout || {}), base: { ...kept, ...base } };
  if (phone) w.layout.phone = { ...(phoneOf(w) || {}), ...phone };
  return w;
};
const snap = (store, id) => {
  const w = byId(store, id);
  return {
    base: structuredClone(baseOf(w)),
    phone: structuredClone(phoneOf(w) || null),
  };
};

test('shiftCol: right when it fits, left at the right edge, no shift when both overflow', () => {
  assert.equal(shiftCol([{ col: 1, span: 40 }], COLS), DUP_SHIFT);
  assert.equal(shiftCol([{ col: 100, span: 30 }], COLS), -DUP_SHIFT); // 102 + 30 - 1 would pass 120
  // full width: neither +2 nor -2 stays inside, so no horizontal shift
  assert.equal(shiftCol([{ col: 1, span: COLS }], COLS), 0);
  // a group keeps one shift: one member at the right edge moves the whole group left
  assert.equal(
    shiftCol(
      [
        { col: 10, span: 20 },
        { col: 100, span: 30 },
      ],
      COLS,
    ),
    -DUP_SHIFT,
  );
  // left would pass column 1, and right would overflow: stay put
  assert.equal(
    shiftCol(
      [
        { col: 1, span: 20 },
        { col: 100, span: 22 },
      ],
      COLS,
    ),
    0,
  );
});

test('a duplicate lands two cells right and two down from the original', () => {
  const store = fresh();
  const original = addWidget(store, F, 0, 'image');
  place(store, original.id, { col: 10, span: 40, row: 8, rows: 6 });
  const before = snap(store, original.id);
  const [copyId] = duplicateWidgets(store, F, 0, [original.id]);
  const copy = baseOf(byId(store, copyId));
  assert.deepEqual(copy, { col: 12, span: 40, row: 10, rows: 6 });
  assert.deepEqual(snap(store, original.id), before);
});

test('a duplicate at the right edge offsets left instead, and stays inside the columns', () => {
  const store = fresh();
  const original = addWidget(store, F, 0, 'image');
  place(store, original.id, { col: 81, span: 40, row: 4, rows: 6 }); // 83 + 40 - 1 would be 122
  const [copyId] = duplicateWidgets(store, F, 0, [original.id]);
  const copy = baseOf(byId(store, copyId));
  assert.equal(copy.col, 79);
  assert.equal(copy.row, 6);
  assert.equal(copy.span, 40);
  assert.ok(copy.col >= 1 && copy.col + copy.span - 1 <= COLS);
});

test('a full-width duplicate only moves down, and a neighbour stays put', () => {
  const store = fresh();
  const wide = addWidget(store, F, 0, 'list');
  place(store, wide.id, { col: 1, span: COLS, row: 1 });
  const other = addWidget(store, F, 0, 'image');
  place(store, other.id, { col: 70, span: 20, row: 20, rows: 6 });
  const beforeOther = snap(store, other.id);
  const [copyId] = duplicateWidgets(store, F, 0, [wide.id]);
  const copy = baseOf(byId(store, copyId));
  assert.equal(copy.col, 1);
  assert.equal(copy.span, COLS);
  assert.equal(copy.row, 1 + DUP_SHIFT);
  assert.deepEqual(snap(store, other.id), beforeOther);
});

test('a group keeps its shape, offset together, and the other widgets do not move', () => {
  const store = fresh();
  const a = addWidget(store, F, 0, 'text');
  const b = addWidget(store, F, 0, 'image');
  const c = addWidget(store, F, 0, 'button');
  place(store, a.id, { col: 8, span: 30, row: 5 });
  place(store, b.id, { col: 42, span: 24, row: 11, rows: 6 });
  place(store, c.id, { col: 80, span: 20, row: 30 });
  const beforeC = snap(store, c.id);
  const copies = duplicateWidgets(store, F, 0, [a.id, b.id]);
  assert.equal(copies.length, 2);
  const ca = baseOf(byId(store, copies[0]));
  const cb = baseOf(byId(store, copies[1]));
  assert.deepEqual([ca.col, ca.row, ca.span], [10, 7, 30]);
  assert.deepEqual([cb.col, cb.row, cb.span], [44, 13, 24]);
  assert.equal(cb.col - ca.col, 42 - 8);
  assert.equal(cb.row - ca.row, 11 - 5);
  assert.deepEqual(snap(store, c.id), beforeC);
  assert.deepEqual([baseOf(byId(store, a.id)).col, baseOf(byId(store, a.id)).row], [8, 5]);
  assert.deepEqual([baseOf(byId(store, b.id)).col, baseOf(byId(store, b.id)).row], [42, 11]);
});

test("a copy uses the original's shown row, and its phone area is offset on the phone grid", () => {
  const store = fresh();
  const original = addWidget(store, F, 0, 'image');
  place(store, original.id, { col: 4, span: 40, row: 12, rows: 6 }, { col: 2, span: 20, row: 12, rows: 20 });
  const [copyId] = duplicateWidgets(store, F, 0, [original.id], {
    shown: { [original.id]: { row: 20, rows: 28 } },
    shownPhone: { [original.id]: { row: 18, rows: 20 } },
  });
  const copy = byId(store, copyId);
  assert.equal(baseOf(copy).col, 6);
  assert.equal(baseOf(copy).row, 22); // shown row 20 + 2, not the stored 12
  assert.equal(phoneOf(copy).col, 4);
  assert.equal(phoneOf(copy).row, 20);
  assert.equal(phoneOf(copy).span, 20);
  assert.ok(phoneOf(copy).col + phoneOf(copy).span - 1 <= MCOLS);
  // a full-width phone area only moves down
  place(store, original.id, {}, { col: 1, span: MCOLS, row: 5, rows: 10 });
  const [again] = duplicateWidgets(store, F, 0, [original.id]);
  assert.equal(phoneOf(byId(store, again)).col, 1);
  assert.equal(phoneOf(byId(store, again)).row, 7);
});

test('duplicateWidget is the same path as duplicateWidgets, and the copy is free', () => {
  const store = fresh();
  const leader = addWidget(store, F, 0, 'text');
  const follower = addWidget(store, F, 0, 'image');
  place(store, leader.id, { col: 5, span: 40, row: 3 });
  place(store, follower.id, { col: 5, span: 40, rows: 6, link: { to: leader.id, gap: 8 } }); // row 3 + 1 + 8 = 12
  const j = sec(store).widgets.findIndex((w) => w.id === follower.id);
  const copy = duplicateWidget(store, F, 0, j);
  assert.equal(baseOf(copy).col, 7);
  assert.equal(baseOf(copy).row, 14);
  assert.ok(!('link' in baseOf(copy)));
  assert.deepEqual(baseOf(byId(store, follower.id)).link, { to: leader.id, gap: 8 });
});

test('the toolbar selects the copies after duplicating', () => {
  const src = readFileSync(
    new URL('../src/editor/svelte/sections/SectionToolbar.svelte', import.meta.url),
    'utf8',
  );
  assert.match(src, /const copies = run\(duplicateWidgets, \{ shown, shownPhone \}\);/);
  assert.match(src, /if \(copies\?\.length\) selectWidgets\(copies\);/);
  // one shared function: the single-widget helper calls the same one
  const ops = readFileSync(new URL('../src/editor/layout-ops.js', import.meta.url), 'utf8');
  assert.match(
    ops,
    /export function duplicateWidget\([\s\S]*?const \[copyId\] = duplicateWidgets\(store, file, at, \[id\]\);/,
  );
});

test('a duplicated group keeps follows between its members; a follow of someone outside is dropped', () => {
  const store = fresh();
  const a = addWidget(store, F, 0, 'image');
  const b = addWidget(store, F, 0, 'image');
  const outside = addWidget(store, F, 0, 'text');
  const c = addWidget(store, F, 0, 'button');
  place(store, a.id, { col: 8, span: 30, row: 5, rows: 6 });
  place(store, b.id, { col: 8, span: 30, row: 11, rows: 4, link: { to: a.id, gap: 0 } });
  place(store, outside.id, { col: 50, span: 20, row: 1 });
  place(store, c.id, { col: 8, span: 20, row: 18, link: { to: outside.id, gap: 3 } });
  const copies = duplicateWidgets(store, F, 0, [a.id, b.id, c.id]);
  const [a2, b2, c2] = copies.map((id) => byId(store, id));
  assert.deepEqual(baseOf(b2).link, { to: a2.id, gap: 0 });
  assert.ok(!('link' in baseOf(a2)));
  assert.ok(!('link' in baseOf(c2))); // followed a widget not in the group
  // originals unchanged, and each copy has one link or none (not two)
  assert.deepEqual(baseOf(byId(store, b.id)).link, { to: a.id, gap: 0 });
  assert.deepEqual(baseOf(byId(store, c.id)).link, { to: outside.id, gap: 3 });
  assert.equal(Object.keys(baseOf(b2).link).length, 2);
});

test("resizing a duplicated leader moves its copy's follower (B' follows A')", () => {
  const store = fresh();
  const a = addWidget(store, F, 0, 'image');
  const b = addWidget(store, F, 0, 'image');
  place(store, a.id, { col: 8, span: 30, row: 5, rows: 6 });
  place(store, b.id, { col: 8, span: 30, row: 11, rows: 4, link: { to: a.id, gap: 0 } });
  const [a2, b2] = duplicateWidgets(store, F, 0, [a.id, b.id]);
  assert.deepEqual(baseOf(byId(store, b2)).link, { to: a2, gap: 0 });
  assert.equal(baseOf(byId(store, a2)).row, 7);
  assert.equal(baseOf(byId(store, b2)).row, undefined); // a follower stores no row
  assert.equal(settledAreas(sec(store).widgets).get(b2).row, 13);
  const ja = sec(store).widgets.findIndex((w) => w.id === a2);
  const beforeB = snap(store, b2);
  const beforeOrigB = snap(store, b.id);
  placeWidget(store, F, 0, ja, { col: 10, span: 30, row: 7, rows: 10 });
  assert.equal(baseOf(byId(store, a2)).rows, 10);
  assert.equal(baseOf(byId(store, b2)).row, undefined);
  assert.equal(settledAreas(sec(store).widgets).get(b2).row, 17); // 7 + 10 + gap 0
  assert.deepEqual(baseOf(byId(store, b2)).link, { to: a2, gap: 0 });
  // the original B did not move, and A' did not pick up a second link
  assert.deepEqual(snap(store, b.id), beforeOrigB);
  assert.ok(!('link' in baseOf(byId(store, a2))));
  assert.equal(beforeB.base.row, undefined);
});

test("a group's phone follows are remapped the same way", () => {
  const store = fresh();
  const a = addWidget(store, F, 0, 'image');
  const b = addWidget(store, F, 0, 'image');
  place(
    store,
    a.id,
    { col: 8, span: 30, row: 5, rows: 6 },
    { col: 2, span: 20, row: 4, rows: 8 },
  );
  place(
    store,
    b.id,
    { col: 8, span: 30, row: 13, rows: 4, link: { to: a.id, gap: 2 } },
    { col: 2, span: 20, row: 12, rows: 6, link: { to: a.id, gap: 0 } },
  );
  const [a2, b2] = duplicateWidgets(store, F, 0, [a.id, b.id]);
  assert.deepEqual(baseOf(byId(store, b2)).link, { to: a2, gap: 2 });
  assert.deepEqual(phoneOf(byId(store, b2)).link, { to: a2, gap: 0 });
  assert.equal(phoneOf(byId(store, a2)).col, 4);
  assert.equal(phoneOf(byId(store, b2)).col, 4);
  assert.equal(phoneOf(byId(store, b2)).row, undefined);
  assert.equal(settledAreas(sec(store).widgets, true).get(b2).row, 14); // under A', gap 0
  assert.ok(!('link' in (phoneOf(byId(store, a2)) || {})));
});

