/** Free widgets and links (src/render/layout/links.js, flow.js), fit text (type.js), */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveRows } from '../src/render/layout/flow.js';
import {
  widgetClass,
  widgetLinks,
  widgetVars,
  linkOf,
  linkProblems,
  makesLoop,
  newWidget,
  settledAreas,
} from '../src/render/layout/index.js';
import { checkScale } from '../src/render/layout/type.js';
import { flat, lay } from '../scripts/test-layout.mjs';
import { checkContent } from '../src/render/validate.js';
import { createStore } from '../src/editor/store.js';
import {
  addWidget,
  duplicateWidget,
  linkWidget,
  placeWidget,
  placePhone,
  removeWidget,
} from '../src/editor/layout-ops.js';

const it = (id, row, rows, need, link = null) => ({ id, col: 1, span: 120, row, rows, need, link });
const to = (id, gap = 0) => ({ to: id, gap });

test('links: a follower sits its gap below its leader; it moves when the leader grows', () => {
  // text a (auto) grows from 10 to 16 rows: b follows it 2 below, f is free
  const items = [it('a', 1, 10, 16), it('b', 13, 6, 6, to('a', 2)), it('f', 13, 6, 6)];
  const { at, rows } = resolveRows(items, 18);
  assert.deepEqual(at.a, { row: 1, rows: 16 });
  assert.deepEqual(at.b, { row: 19, rows: 6 }); // 16 + 1 + 2
  assert.deepEqual(at.f, { row: 13, rows: 6 }); // free: where it was
  assert.equal(rows, 24);
  // the leader shrinks: the follower comes up with it
  assert.deepEqual(resolveRows([it('a', 1, 10, 4), it('b', 13, 6, 6, to('a', 2))], 18).at.b, {
    row: 7,
    rows: 6,
  });
});

test('links: negative gaps overlap; a follower never goes above row 1', () => {
  const { at } = resolveRows([it('image', 1, 20, 20), it('cap', 30, 3, 3, to('image', -4))]);
  assert.deepEqual(at.cap, { row: 17, rows: 3 }); // its top 4 rows into the image
  assert.equal(resolveRows([it('a', 1, 2, 2), it('b', 9, 1, 1, to('a', -10))]).at.b.row, 1);
});

test('links: chains and several followers of one leader, in the links order', () => {
  // listed followers first: still placed after their leaders
  const items = [
    it('c', 50, 2, 2, to('b', 0)),
    it('b', 40, 5, 8, to('a', 1)),
    it('cap', 40, 2, 2, to('a', 0)),
    it('a', 1, 10, 12),
  ];
  const { at } = resolveRows(items, 10);
  assert.equal(at.b.row, 14); // 12 + 1 + 1
  assert.equal(at.cap.row, 13);
  assert.equal(at.c.row, 22); // b ends at 21
});

test('links: a loop or a missing leader counts as free (and resolving ends)', () => {
  const { at } = resolveRows([it('a', 5, 2, 2, to('b')), it('b', 9, 2, 2, to('a'))]);
  assert.ok(at.a && at.b);
  assert.ok(at.a.row === 5 || at.b.row === 9); // one of them stays where it was
  assert.equal(resolveRows([it('a', 5, 2, 2, to('gone'))]).at.a.row, 5);
  assert.equal(resolveRows([it('a', 5, 2, 2, to('a'))]).at.a.row, 5);
});

test('links on the phone: its own phone link, else the desktop link with the gap halved', () => {
  const widget = lay({ id: 'wdg-bbbb', type: 'text', link: to('wdg-aaaa', 5) });
  assert.deepEqual(linkOf(widget), to('wdg-aaaa', 5));
  assert.deepEqual(linkOf(widget, true), to('wdg-aaaa', 3));
  assert.deepEqual(
    linkOf(lay({ ...flat(widget), link: to('wdg-aaaa', -3) }), true),
    to('wdg-aaaa', -2),
  );
  // a phone area of its own: only its own phone link
  const own = lay({ ...flat(widget), phone: { col: 1, span: 60, row: 1 } });
  assert.equal(linkOf(own, true), null);
  assert.deepEqual(
    linkOf(lay({ ...flat(own), phone: { ...flat(own).phone, link: to('wdg-cccc', -1) } }), true),
    to('wdg-cccc', -1),
  );
  assert.deepEqual(widgetLinks(widget), { 'data-link': 'wdg-aaaa 5', 'data-mlink': 'wdg-aaaa 3' });
  assert.deepEqual(widgetLinks({ id: 'wdg-x' }), { 'data-link': null, 'data-mlink': null });
});

test('links: loops are found; validation rejects unknown, other sections, self, loops', () => {
  const widgets = [
    lay({ id: 'wdg-aaaa', type: 'text' }),
    lay({ id: 'wdg-bbbb', type: 'text', link: to('wdg-aaaa') }),
    lay({ id: 'wdg-cccc', type: 'text', link: to('wdg-bbbb') }),
  ];
  assert.equal(makesLoop(widgets, 'wdg-aaaa', 'wdg-cccc'), true);
  assert.equal(makesLoop(widgets, 'wdg-aaaa', 'wdg-aaaa'), true);
  assert.equal(makesLoop(widgets, 'wdg-cccc', 'wdg-aaaa'), false);
  assert.deepEqual(linkProblems(widgets), []);
  const F = 'pages/pag-tpage.json';
  const page = (s1, s2 = []) => ({
    version: 1,
    kind: 'page',
    id: 'pag-t001',

    sections: [
      { id: 'sec-aaaa', widgets: s1 },
      { id: 'sec-bbbb', widgets: s2 },
    ],
  });
  assert.deepEqual(checkContent(F, page(widgets)), []);
  const loop = [lay({ id: 'wdg-aaaa', type: 'text', link: to('wdg-cccc') }), ...widgets.slice(1)];
  assert.deepEqual(checkContent(F, page(loop)), [
    'section 1: links make a loop: wdg-aaaa -> wdg-cccc -> wdg-bbbb -> wdg-aaaa',
  ]);
  assert.deepEqual(
    checkContent(F, page([lay({ id: 'wdg-aaaa', type: 'text', link: to('wdg-zzzz') })])),
    ['section 1: widget "wdg-aaaa" layout.base.link follows "wdg-zzzz", which isn\'t on the page'],
  );
  assert.deepEqual(
    checkContent(
      F,
      page(
        [lay({ id: 'wdg-aaaa', type: 'text', phone: { link: to('wdg-dddd') } })],
        [lay({ id: 'wdg-dddd', type: 'text' })],
      ),
    ),
    [
      'section 1: widget "wdg-aaaa" layout.phone.link follows "wdg-dddd" of another section (links stay in their section)',
    ],
  );
  assert.deepEqual(
    checkContent(F, page([lay({ id: 'wdg-aaaa', type: 'text', link: to('wdg-aaaa') })])),
    ['section 1: widget "wdg-aaaa" layout.base.link can\'t follow the widget itself'],
  );
  assert.match(
    checkContent(F, page([lay({ id: 'wdg-aaaa', type: 'text', link: { to: 'wdg-x', gap: 1.5 } })]))[0],
    /must be \{ "to"/,
  );
});

test('editor: link, drag a follower (its gap changes), unlink; a new widget follows the one it lands under', () => {
  const F = 'pages/pag-tpage.json';
  const pos = (row, rows) => ({ col: 1, span: 120, row, rows });
  // fixed rows: these widgets' stored rows are what links settle on
  const at = (id, p) => lay({ id, type: 'text', size: 'rows', pos: p });
  const store = createStore();
  store.load({
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-t002',

      sections: [
        {
          id: 'sec-aaaa',
          widgets: [at('wdg-aaaa', pos(1, 10)), at('wdg-bbbb', pos(14, 4)), at('wdg-cccc', pos(20, 4))],
        },
        { id: 'sec-bbbb', widgets: [at('wdg-dddd', pos(1, 4))] },
      ],
    },
  });
  const widgets = () => store.current[F].sections[0].widgets;
  assert.equal(linkWidget(store, F, 0, 1, 'wdg-aaaa', 3), true);
  assert.deepEqual(flat(widgets()[1]).link, to('wdg-aaaa', 3));
  // a follower stores no row: it sits where it was, 10 + 1 + 3
  assert.equal(flat(widgets()[1]).pos.row, undefined);
  assert.equal(settledAreas(widgets()).get('wdg-bbbb').row, 14);
  assert.equal(linkWidget(store, F, 0, 2, 'wdg-bbbb', -2), true);
  assert.equal(flat(widgets()[2]).pos.row, undefined);
  assert.equal(settledAreas(widgets()).get('wdg-cccc').row, 16); // 18 - 2
  // a loop, another section's widget, itself: refused
  assert.equal(linkWidget(store, F, 0, 0, 'wdg-cccc', 0), null);
  assert.equal(linkWidget(store, F, 0, 0, 'wdg-dddd', 0), null);
  assert.equal(linkWidget(store, F, 0, 0, 'wdg-aaaa', 0), null);
  // dragged up 6 rows: still linked, the gap -3 (overlapping); its follower comes along
  placeWidget(store, F, 0, 1, pos(8, 4));
  assert.deepEqual(flat(widgets()[1]).link, to('wdg-aaaa', -3));
  assert.equal(flat(widgets()[2]).pos.row, undefined);
  assert.equal(settledAreas(widgets()).get('wdg-cccc').row, 10);
  // the leader removed: its followers are free
  store.batch(() => {});
  linkWidget(store, F, 0, 1, null);
  assert.ok(!('link' in flat(widgets()[1])));
  store.undo();
  assert.ok(flat(widgets()[1]).link);
  removeWidget(store, F, 0, 0);
  assert.ok(!('link' in flat(widgets()[0])));
  store.undo();
  // a copy is free; a widget added below the others follows the lowest one, here the copy (gap 0, edges touching)
  const copy = duplicateWidget(store, F, 0, 2);
  assert.ok(!('link' in flat(copy)));
  const added = addWidget(store, F, 0, 'image');
  assert.deepEqual(flat(added).link, to(copy.id, 0)); // the copy is the lowest
  assert.ok(!('link' in flat(newWidget('text', new Set()))));
  assert.deepEqual(checkContent(F, store.current[F]), []);
});

test('editor: phone links are separate; the first phone move brings the desktop link along', () => {
  const F = 'pages/pag-tpage.json';
  const store = createStore();
  store.load({
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-t003',

      sections: [
        {
          id: 'sec-aaaa',
          widgets: [
            lay({
              id: 'wdg-aaaa',
              type: 'text',
              size: 'rows',
              pos: { col: 1, span: 120, row: 1, rows: 10 },
            }),
            lay({
              id: 'wdg-bbbb',
              type: 'text',
              size: 'rows',
              pos: { col: 1, span: 60, row: 15, rows: 4 },
              link: to('wdg-aaaa', 4),
            }),
          ],
        },
      ],
    },
  });
  const widget = () => store.current[F].sections[0].widgets[1];
  // on the phone a's halved area ends at row 5; b dropped at row 9: gap 3
  placePhone(store, F, 0, 1, { col: 1, span: 60, row: 9, rows: 2 });
  assert.deepEqual(flat(widget()).phone, {
    col: 1,
    span: 60,
    rows: 2,
    link: to('wdg-aaaa', 3),
  });
  assert.equal(settledAreas(store.current[F].sections[0].widgets, true).get('wdg-bbbb').row, 9);
  assert.deepEqual(flat(widget()).link, to('wdg-aaaa', 4)); // the desktop's unchanged
  linkWidget(store, F, 0, 1, null, 0, { phone: true });
  assert.ok(!('link' in flat(widget()).phone) && flat(widget()).link);
  store.undo();
  // unlinked where the preview shows it (an auto leader grew): it stays on that row
  linkWidget(store, F, 0, 1, null, 0, { phone: true, row: 14 });
  assert.equal(flat(widget()).phone.row, 14);
  linkWidget(store, F, 0, 1, null, 0, { row: 30 });
  assert.ok(!('link' in flat(widget())));
  assert.equal(flat(widget()).pos.row, 30);
});

test('fit text: per widget, one boolean', () => {
  const t = (more) => ({
    id: 'wdg-aaaa',
    type: 'text',
    layout: { base: { col: 1, span: 120, row: 1, rows: 1 } },
    ...more,
  });
  assert.doesNotMatch(widgetClass(t()), /scale/);
  assert.match(widgetClass(t({ scale: true })), / wgt--scale$/);
  assert.doesNotMatch(widgetClass(t({ scale: false })), /scale/);
  assert.doesNotMatch(widgetVars(t({ scale: true })), /--tk/);
  // only text widgets scale
  assert.doesNotMatch(widgetClass({ ...t({ scale: true }), type: 'image' }), /scale/);
  assert.deepEqual(checkScale({ type: 'image', scale: true }), [
    '"scale" is for text widgets (text)',
  ]);
  assert.deepEqual(checkScale({ type: 'text', scale: 'yes' }), [
    '"scale" must be true (or left out: off)',
  ]);
  assert.deepEqual(checkScale({ type: 'text', scale: true }), []);
  assert.deepEqual(checkScale({ type: 'text' }), []);
  assert.equal(checkScale({ type: 'text', fit: true }).length, 1);
  assert.match(checkScale({ type: 'text', fit: true })[0], /a line's now/);
});
