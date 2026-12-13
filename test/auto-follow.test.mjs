/** Auto-follow: a flush drop or resize writes { to, gap: 0 }; never on load (see auto-follow-guard). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  autoFollowLink,
  isFlushUnder,
  pickFlushLeader,
  settledAreas,
  sharedColumns,
} from '../src/render/layout/index.js';
import { flat, lay } from '../scripts/test-layout.mjs';
import { createStore } from '../src/editor/store.js';
import {
  addWidget,
  duplicateWidgets,
  linkWidget,
  moveWidgetTo,
  moveWidgets,
  placePhone,
  placeWidget,
} from '../src/editor/layout-ops.js';

const F = 'pages/pag-tpage.json';
const pos = (row, rows, col = 1, span = 120) => ({ col, span, row, rows });
const at = (id, p, more = {}) => lay({ id, type: 'text', size: 'rows', pos: p, ...more });
const to = (id, gap = 0) => ({ to: id, gap });

function page(widgets) {
  return {
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-t040',
      sections: [{ id: 'sec-aaaa', widgets }],
    },
  };
}

function load(widgets) {
  const store = createStore();
  store.load(page(widgets));
  return store;
}

const widgetsOf = (store) => store.current[F].sections[0].widgets;
const linkOfW = (store, i) => flat(widgetsOf(store)[i]).link;
// where a widget sits: a follower stores no row, its row is its leader's bottom plus the gap (#56)
const rowOf = (store, id, s = 0) => settledAreas(store.current[F].sections[s].widgets).get(id).row;

test('flush: top on the bottom, overlapping columns; a gap or a miss is not flush', () => {
  const a = { col: 1, span: 40, row: 1, rows: 10 };
  const b = { col: 20, span: 40, row: 11, rows: 4 };
  assert.equal(isFlushUnder(a, b), true);
  assert.equal(sharedColumns(a, b), 21);
  assert.equal(isFlushUnder(a, { ...b, row: 12 }), false);
  assert.equal(isFlushUnder(a, { ...b, col: 41, span: 20 }), false);
});

test('pickFlushLeader: most shared columns, then higher layer, then later in the section', () => {
  const b = { col: 20, span: 20, row: 11, rows: 4 };
  const a = { id: 'wdg-aaaa', col: 1, span: 24, row: 1, rows: 10, layer: 0 };
  const c = { id: 'wdg-cccc', col: 16, span: 40, row: 1, rows: 10, layer: 0 };
  const widgets = [
    at('wdg-aaaa', pos(1, 10, 1, 24)),
    at('wdg-bbbb', pos(11, 4, 20, 20)),
    at('wdg-cccc', pos(1, 10, 16, 40)),
  ];
  assert.equal(pickFlushLeader('wdg-bbbb', b, [a, c], widgets), 'wdg-cccc');
  const a2 = { ...a, col: 16, span: 24 };
  const c2 = { ...c, col: 16, span: 24, layer: 1 };
  assert.equal(
    pickFlushLeader('wdg-bbbb', { ...b, col: 16, span: 24 }, [a2, c2], widgets),
    'wdg-cccc',
  );
  const c3 = { ...c2, layer: 0 };
  const areas = [a2, c3];
  assert.equal(
    pickFlushLeader('wdg-bbbb', { ...b, col: 16, span: 24 }, areas, widgets),
    'wdg-cccc',
  );
});

test('autoFollowLink: flush writes gap 0; a gapped follow stays; a gap-0 follow off the edge unlinks', () => {
  const a = { id: 'wdg-aaaa', col: 1, span: 120, row: 1, rows: 10 };
  const areas = [a, { id: 'wdg-bbbb', col: 1, span: 120, row: 11, rows: 4 }];
  const widgets = [at('wdg-aaaa', pos(1, 10)), at('wdg-bbbb', pos(11, 4))];
  const flush = { col: 1, span: 120, row: 11, rows: 4 };
  assert.deepEqual(autoFollowLink(null, 'wdg-bbbb', flush, areas, widgets), to('wdg-aaaa', 0));
  const away = { col: 1, span: 120, row: 20, rows: 4 };
  const areasAway = [a, { id: 'wdg-bbbb', ...away }];
  assert.equal(autoFollowLink(to('wdg-aaaa', 0), 'wdg-bbbb', away, areasAway, widgets), null);
  assert.deepEqual(
    autoFollowLink(to('wdg-aaaa', 2), 'wdg-bbbb', away, areasAway, widgets),
    to('wdg-aaaa', 9),
  );
  assert.deepEqual(
    autoFollowLink(to('wdg-aaaa', 2), 'wdg-bbbb', flush, areas, widgets),
    to('wdg-aaaa', 0),
  );
});

test('placeWidget: a flush drop writes gap 0; a one-row gap stays free', () => {
  const store = load([at('wdg-aaaa', pos(1, 10)), at('wdg-bbbb', pos(20, 4))]);
  placeWidget(store, F, 0, 1, pos(11, 4));
  assert.deepEqual(linkOfW(store, 1), to('wdg-aaaa', 0));
  assert.equal(flat(widgetsOf(store)[1]).pos.row, undefined);
  assert.equal(rowOf(store, 'wdg-bbbb'), 11);
  const store2 = load([at('wdg-aaaa', pos(1, 10)), at('wdg-bbbb', pos(20, 4))]);
  placeWidget(store2, F, 0, 1, pos(12, 4));
  assert.equal(linkOfW(store2, 1), undefined);
  assert.equal(flat(widgetsOf(store2)[1]).pos.row, 12);
});

test('placeWidget: moving a gap-0 follow off the edge unlinks and keeps its row', () => {
  const store = load([
    at('wdg-aaaa', pos(1, 10)),
    at('wdg-bbbb', pos(11, 4), { link: to('wdg-aaaa', 0) }),
  ]);
  placeWidget(store, F, 0, 1, pos(20, 4));
  assert.equal(linkOfW(store, 1), undefined);
  assert.equal(flat(widgetsOf(store)[1]).pos.row, 20);
});

test('placeWidget: a gapped follow keeps following (the gap updates); parked flush it becomes gap 0', () => {
  const store = load([
    at('wdg-aaaa', pos(1, 10)),
    at('wdg-bbbb', pos(14, 4), { link: to('wdg-aaaa', 3) }),
  ]);
  placeWidget(store, F, 0, 1, pos(18, 4));
  assert.deepEqual(linkOfW(store, 1), to('wdg-aaaa', 7));
  placeWidget(store, F, 0, 1, pos(11, 4));
  assert.deepEqual(linkOfW(store, 1), to('wdg-aaaa', 0));
});

test('placeWidget: resizing A down to meet a free B links B; a sideways-only resize does not', () => {
  const store = load([at('wdg-aaaa', pos(1, 8, 1, 40)), at('wdg-bbbb', pos(11, 4, 1, 40))]);
  placeWidget(store, F, 0, 0, pos(1, 10, 1, 40));
  assert.deepEqual(linkOfW(store, 1), to('wdg-aaaa', 0));
  const store2 = load([at('wdg-aaaa', pos(1, 10, 1, 40)), at('wdg-bbbb', pos(11, 4, 1, 40))]);
  placeWidget(store2, F, 0, 0, pos(1, 10, 1, 80));
  assert.equal(
    linkOfW(store2, 1),
    undefined,
    'bottom unchanged: existing flush content stays free',
  );
});

test('placeWidget: no auto-link when the leader would loop', () => {
  const store = load([
    at('wdg-aaaa', pos(11, 4), { link: to('wdg-bbbb', 0) }),
    at('wdg-bbbb', pos(20, 4)),
  ]);
  placeWidget(store, F, 0, 1, pos(1, 10));
  // B is now above A; A still follows B (gapped/gap-0). B must not follow A.
  assert.equal(linkOfW(store, 1), undefined);
  assert.deepEqual(linkOfW(store, 0), to('wdg-bbbb', 0));
});

test('placePhone: a flush drop writes the phone link, not the desktop one', () => {
  const store = load([
    at('wdg-aaaa', pos(1, 10), { phone: pos(1, 5, 1, 60) }),
    at('wdg-bbbb', pos(20, 4), { phone: pos(20, 2, 1, 60) }),
  ]);
  placePhone(store, F, 0, 1, pos(6, 2, 1, 60));
  const b = flat(widgetsOf(store)[1]);
  assert.deepEqual(b.phone.link, to('wdg-aaaa', 0));
  assert.equal(b.link, undefined);
});

test('moveWidgets: a nudge off a gap-0 follow unlinks; a group of already-flush free widgets stays free', () => {
  const store = load([
    at('wdg-aaaa', pos(1, 10)),
    at('wdg-bbbb', pos(11, 4), { link: to('wdg-aaaa', 0) }),
  ]);
  moveWidgets(store, F, 0, ['wdg-bbbb'], 0, 2);
  assert.equal(linkOfW(store, 1), undefined);
  assert.equal(flat(widgetsOf(store)[1]).pos.row, 13);

  const g = load([at('wdg-aaaa', pos(1, 10)), at('wdg-bbbb', pos(11, 4))]);
  moveWidgets(g, F, 0, ['wdg-aaaa', 'wdg-bbbb'], 0, 5);
  assert.equal(linkOfW(g, 1), undefined, 'no in-group auto-link on a group move');
  assert.equal(flat(widgetsOf(g)[0]).pos.row, 6);
  assert.equal(flat(widgetsOf(g)[1]).pos.row, 16);
});

test('linkWidget Detach: unlinked, it stays on the shown row', () => {
  const store = load([
    at('wdg-aaaa', pos(1, 10)),
    at('wdg-bbbb', pos(11, 4), { link: to('wdg-aaaa', 0) }),
  ]);
  linkWidget(store, F, 0, 1, null, 0, { row: 11 });
  assert.equal(linkOfW(store, 1), undefined);
  assert.equal(flat(widgetsOf(store)[1]).pos.row, 11);
});

// a new widget lands flush under the lowest one: it starts out following it, gap 0 (#4)
const added = (store, shown) => {
  const w = addWidget(store, F, 0, 'text', { shown });
  return flat(widgetsOf(store).find((x) => x.id === w.id));
};

test('addWidget: a new widget under another starts linked to it, gap 0, on its first row below', () => {
  const store = load([at('wdg-aaaa', pos(1, 10))]);
  const w = added(store);
  assert.equal(w.pos.row, undefined);
  assert.equal(rowOf(store, w.id), 11);
  assert.deepEqual(w.link, to('wdg-aaaa', 0));
  assert.equal(w.phone, undefined, 'desktop only: the phone stacks by itself');
});

test('addWidget: it follows the lowest widget, by the rows the preview measured', () => {
  const store = load([at('wdg-aaaa', pos(1, 10)), at('wdg-bbbb', pos(1, 6, 1, 40))]);
  assert.deepEqual(added(store).link, to('wdg-aaaa', 0));
  const store2 = load([at('wdg-aaaa', pos(1, 10)), at('wdg-bbbb', pos(1, 6, 1, 40))]);
  const w = added(store2, { 'wdg-bbbb': { row: 1, rows: 14 } });
  assert.equal(w.pos.row, undefined);
  assert.deepEqual(w.link, to('wdg-bbbb', 0));
});

test('addWidget: the first widget of a section is free; the next follows it', () => {
  const store = createStore();
  store.load({
    [F]: { version: 1, kind: 'page', id: 'pag-t040', sections: [{ id: 'sec-aaaa', widgets: [] }] },
  });
  const first = added(store);
  assert.equal(first.link, undefined);
  const second = added(store);
  assert.deepEqual(second.link, to(first.id, 0));
});

test('addWidget: other widgets are left as they are, flush pairs included', () => {
  const store = load([at('wdg-aaaa', pos(1, 10)), at('wdg-bbbb', pos(11, 4))]);
  added(store);
  assert.equal(linkOfW(store, 0), undefined);
  assert.equal(linkOfW(store, 1), undefined);
});

test('moveWidgetTo: a widget moved to another section follows the lowest widget there; an empty one leaves it free', () => {
  const store = createStore();
  store.load({
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-t040',
      sections: [
        {
          id: 'sec-aaaa',
          widgets: [
            at('wdg-aaaa', pos(1, 10)),
            at('wdg-bbbb', pos(11, 4), { link: to('wdg-aaaa', 0) }),
          ],
        },
        { id: 'sec-bbbb', widgets: [at('wdg-cccc', pos(1, 6))] },
        { id: 'sec-cccc', widgets: [] },
      ],
    },
  });
  moveWidgetTo(store, F, 0, 1, 1, 1);
  const [s0, s1] = store.current[F].sections;
  const moved = flat(s1.widgets.find((w) => w.id === 'wdg-bbbb'));
  assert.equal(moved.pos.row, undefined);
  assert.equal(rowOf(store, 'wdg-bbbb', 1), 7);
  assert.deepEqual(moved.link, to('wdg-cccc', 0));
  assert.equal(flat(s0.widgets[0]).link, undefined);
  moveWidgetTo(store, F, 1, 1, 2, 0);
  assert.equal(flat(store.current[F].sections[2].widgets[0]).link, undefined);
});

// #101, #104 (moved from delete-jump-101.browser, #133): duplicating a widget with the preview on
// Phone puts the copy 2 rows below its original on Desktop and on Phone, and moves no other
// widget. The About section of fixture site-b; `shown` hands the editor the rows the preview
// shows, a few rows lower than the stored heights settle them.
test('duplicating a widget: the copy is 2 rows below where its original is shown, on Desktop and on Phone, and no other widget moves', () => {
  const page = JSON.parse(
    readFileSync(new URL('./fixtures/site-b/content/en/pages/pag-lyos.json', import.meta.url), 'utf8'),
  );
  const store = load(page.sections[0].widgets);
  const shownOf = (phone) =>
    Object.fromEntries(
      [...settledAreas(widgetsOf(store), phone).entries()].map(([id, a]) => [id, { row: a.row + (phone ? 2 : 3), rows: a.rows }]),
    );
  const shown = { shown: shownOf(false), shownPhone: shownOf(true) };
  const layouts = () => Object.fromEntries(widgetsOf(store).map((w) => [w.id, structuredClone(w.layout)]));
  const before = layouts();
  const [copy] = duplicateWidgets(store, F, 0, ['wdg-ab0h'], shown);
  assert.ok(copy && copy !== 'wdg-ab0h', 'a copy with a new id');
  const made = widgetsOf(store).find((w) => w.id === copy);
  assert.equal(flat(made).pos.row, shown.shown['wdg-ab0h'].row + 2, 'the copy is 2 rows below its original (Desktop)');
  assert.equal(flat(made).phone.row, shown.shownPhone['wdg-ab0h'].row + 2, 'the copy is 2 rows below its original (Phone)');
  assert.equal(flat(made).link, undefined, 'the copy is free');
  const after = layouts();
  delete after[copy];
  assert.deepEqual(after, before, 'no other widget moves');
});
