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
  shiftCol,
} from '../src/editor/layout-ops.js';
import { COLS, MCOLS, baseOf, phoneOf } from '../src/render/layout/index.js';

const F = 'pages/index.json';
const fresh = () => {
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pg-t045', sections: [] } });
  addSection(store, F);
  return store;
};
const sec = (store) => store.current[F].sections[0];
const byId = (store, id) => sec(store).widgets.find((w) => w.id === id);
const place = (store, id, base, phone) => {
  const w = byId(store, id);
  w.layout = { ...(w.layout || {}), base: { ...baseOf(w), ...base } };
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
  const original = addWidget(store, F, 0, 'photo');
  place(store, original.id, { col: 10, span: 40, row: 8, rows: 6 });
  const before = snap(store, original.id);
  const [copyId] = duplicateWidgets(store, F, 0, [original.id]);
  const copy = baseOf(byId(store, copyId));
  assert.deepEqual(copy, { col: 12, span: 40, row: 10, rows: 6 });
  assert.deepEqual(snap(store, original.id), before);
});

test('a duplicate at the right edge offsets left instead, and stays inside the columns', () => {
  const store = fresh();
  const original = addWidget(store, F, 0, 'photo');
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
  const other = addWidget(store, F, 0, 'photo');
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
  const b = addWidget(store, F, 0, 'photo');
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
  const original = addWidget(store, F, 0, 'photo');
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
  const follower = addWidget(store, F, 0, 'photo');
  place(store, leader.id, { col: 5, span: 40, row: 3 });
  place(store, follower.id, { col: 5, span: 40, row: 12, rows: 6, link: { to: leader.id, gap: 2 } });
  const j = sec(store).widgets.findIndex((w) => w.id === follower.id);
  const copy = duplicateWidget(store, F, 0, j);
  assert.equal(baseOf(copy).col, 7);
  assert.equal(baseOf(copy).row, 14);
  assert.ok(!('link' in baseOf(copy)));
  assert.deepEqual(baseOf(byId(store, follower.id)).link, { to: leader.id, gap: 2 });
});

test('the toolbar selects the copies after duplicating', () => {
  const src = readFileSync(
    new URL('../src/editor/svelte/SectionToolbar.svelte', import.meta.url),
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
