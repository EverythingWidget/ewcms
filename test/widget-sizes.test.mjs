/** Phase 3 of the layout engine: widget sizes, the phone grid. */
import { flat, lay } from '../scripts/test-layout.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkContent } from '../src/render/validate.js';
import {
  HEIGHTS,
  MCOLS,
  anchorOf,
  widgetClass,
  widgetVars,
  fitRows,
  halfArea,
  phoneRowsOf,
  nameProblems,
  phoneAreaOf,
  ratioOf,
  rowsOf,
  phoneHeightOf,
  sectionAnchor,
  sectionClass,
  sectionVars,
} from '../src/render/layout/index.js';
import { createStore } from '../src/editor/store.js';
import {
  placeWidget,
  placePhone,
  resetPhone,
  setWidget,
  setPhoneHeight,
  setSection,
  setSectionRows,
} from '../src/editor/layout-ops.js';

const F = 'pages/pag-test.json';
const pos = { col: 3, span: 10, row: 5, rows: 20 };
const wgt = (more = {}) => lay({ id: 'wdg-aaaa', type: 'text', pos, ...more });
const sec = (widgets, more = {}) => ({ id: 'sec-aaaa', widgets, ...more });

test('ratios: "w:h" with positive numbers', () => {
  assert.deepEqual(ratioOf('16:9'), [16, 9]);
  assert.deepEqual(ratioOf(' 2.39:1 '), [2.39, 1]);
  for (const bad of ['16/9', '0:1', '1:', 'wide', undefined, 3]) assert.equal(ratioOf(bad), null);
});

const HALF = ';--mc:2;--ms:5;--mr:3;--mrs:10'; // pos halved onto the phone grid

test('sizes: auto by default; every widget spans its stored rows (rows.js works out what it needs)', () => {
  assert.equal(widgetClass(wgt()), 'wgt wgt--text wgt--auto');
  // auto: no stored rows (rows.js measures them): 1 until then
  assert.equal(widgetVars(wgt()), '--c:3;--s:10;--r:5;--rs:1;--mc:2;--ms:5;--mr:3;--mrs:1');
  const aspect = wgt({ size: 'aspect', aspect: '4:5' });
  assert.equal(widgetClass(aspect), 'wgt wgt--text wgt--aspect');
  assert.equal(widgetVars(aspect), '--c:3;--s:10;--r:5;--rs:20;--ar:4 / 5' + HALF);
  // no valid ratio: sized by its content
  assert.equal(widgetClass(wgt({ size: 'aspect', aspect: 'x' })), 'wgt wgt--text wgt--auto');
  assert.equal(widgetClass(wgt({ size: 'rows' })), 'wgt wgt--text'); // fixed rows
  assert.equal(widgetClass(wgt({ size: 'huge' })), 'wgt wgt--text wgt--auto'); // unknown: auto
  assert.equal(rowsOf(sec([aspect], { rows: 1 })), 24);
  assert.equal(rowsOf(sec([wgt()], { rows: 1 })), 5);
});

test('phone grid: 60 columns; a widget without a phone area stacks full width', () => {
  const placed = wgt({ size: 'rows', phone: { col: 55, span: 9, row: 3, rows: 4 } }); // span cut at column 60
  assert.equal(widgetVars(placed), '--c:3;--s:10;--r:5;--rs:20;--mc:55;--ms:6;--mr:3;--mrs:4');
  const s = sec([placed, { ...wgt({ size: 'rows' }), id: 'wdg-bbbb' }]);
  // wdg-bbbb stacked: full width, its desktop shape kept (20 rows over 10 columns: 120 over 60),
  // from its desktop top halved (row 3): rows 3-122
  assert.equal(phoneRowsOf(s), 122);
  assert.match(sectionVars(s), /;--mrows:122$/);
  assert.equal(sectionClass(s), 'sec'); // nothing stacks
  // a phone layout without an area: the halved area
  const only = sec([wgt({ size: 'rows', phone: {} })]);
  assert.match(widgetVars(only.widgets[0]), new RegExp(`${HALF}$`));
  assert.equal(phoneAreaOf(only.widgets[0]).span, 5);
  // halving: the cells it covers (first rounded down, last up), at least one
  assert.deepEqual(halfArea({ col: 1, span: 120, row: 1, rows: 9 }), {
    col: 1,
    span: 60,
    row: 1,
    rows: 5,
  });
  assert.deepEqual(halfArea({ col: 61, span: 60, row: 11, rows: 1 }), {
    col: 31,
    span: 30,
    row: 6,
    rows: 1,
  });
  assert.deepEqual(halfArea({ col: 2, span: 1, row: 2, rows: 1 }), {
    col: 1,
    span: 1,
    row: 1,
    rows: 1,
  });
  assert.equal(MCOLS, 60);
});

test('sections: a minimum height (fit, 1/3, 1/2, full screen), content always centred', () => {
  assert.deepEqual(HEIGHTS, ['custom', 'auto', 'third', 'half', 'full']);
  const cls = (more) => sectionClass(sec([], more));
  assert.equal(cls({}), 'sec'); // fit (the default): its rows
  assert.equal(cls({ height: 'auto' }), 'sec');
  assert.equal(cls({ height: 'third' }), 'sec sec--h-third');
  assert.equal(cls({ height: 'half', width: 'full' }), 'sec sec--h-half sec--full');
  assert.equal(cls({ height: 'full' }), 'sec sec--h-full');
  // custom: at least rows.min square cells (phones: half, rounded up), only with its rows
  const custom = sec([], { height: 'custom', rows: { min: 41 } });
  assert.equal(sectionClass(custom), 'sec sec--h-custom');
  assert.equal(sectionVars(custom), '--rows:41;--mrows:21;--minrows:41;--mminrows:21');
  // never shorter than its content: a widget reaching row 60 makes it 60 rows
  const deep = [wgt({ layout: { base: { col: 1, span: 10, row: 51, rows: 10 } } })];
  assert.equal(
    sectionVars(sec(deep, { height: 'custom', rows: { min: 41 } })),
    '--rows:60;--mrows:30;--minrows:41;--mminrows:21',
  );
  assert.equal(cls({ height: 'custom' }), 'sec'); // no rows: as fit
  assert.equal(sectionVars(sec([], { height: 'auto', rows: { min: 9 } })), '--rows:1;--mrows:1');
  const of = (more) =>
    checkContent(F, { version: 1, kind: 'page', id: 'pag-t018', sections: [sec([], more)] });
  assert.deepEqual(of({ height: 'custom', rows: { min: 30 } }), []);
  assert.deepEqual(of({ height: 'custom' }), [
    'section 1: "rows.min" must be a whole number of rows from 1 (a custom height)',
  ]);
  assert.deepEqual(of({ height: 'custom', rows: { min: 1000 } }), [
    'section 1: "rows.min" must be a whole number of rows from 1 to 999',
  ]);
  assert.deepEqual(of({ height: 'half', rows: { min: 8 } }), [
    'section 1: "rows" must be left out unless the height is custom',
  ]);
  // an unknown height renders as fit; keys sections no longer have are ignored
  const old = sec([], { height: 'screen', align: 'bottom', rows: 9, spacing: { top: 4 } });
  assert.equal(sectionClass(old), 'sec');
  assert.equal(sectionVars(old), '--rows:1;--mrows:1');
  // its rows: down to its lowest widget
  const widgets = [wgt({ layout: { base: { col: 1, span: 10, row: 3, rows: 5 } } })];
  assert.equal(sectionVars(sec(widgets, { rows: 20 })), '--rows:7;--mrows:4');
});

test('section names: an anchor (id) from the name, unique on the page, a letter first', () => {
  assert.equal(anchorOf('Our People'), 'our-people');
  assert.equal(anchorOf('  Café & Crème — 2026! '), 'cafe-creme-2026');
  assert.equal(sectionAnchor(sec([], { name: 'Our People' })), 'our-people');
  assert.equal(sectionAnchor(sec([], {})), '');
  assert.equal(sectionAnchor(sec([], { name: '2026' })), ''); // a number: an album image's hash
  assert.equal(sectionAnchor(sec([], { name: 'Main' })), ''); // the page's own id
  const named = (...names) => names.map((name, i) => sec([], { id: `sec-n${i}00`, name }));
  assert.deepEqual(nameProblems(named('Our people', '', undefined, 'Work')), ['', '', '', '']);
  const of = (...names) =>
    checkContent(F, { version: 1, kind: 'page', id: 'pag-t019', sections: named(...names) });
  assert.deepEqual(of('Our people', 'Work'), []);
  assert.deepEqual(of('Our People', 'our  people!'), [
    'section 2: "name" #our-people is already section 1\'s anchor',
  ]);
  assert.deepEqual(of('!!!'), [
    'section 1: "name" needs a letter or a digit (it becomes the section\'s #anchor)',
  ]);
  assert.deepEqual(of('3 rooms'), [
    'section 1: "name" #3-rooms must start with a letter (a number is an image\'s link)',
  ]);
  assert.deepEqual(of('portal'), ['section 1: "name" #portal is taken by the page itself']);
  assert.deepEqual(
    checkContent(F, { version: 1, kind: 'page', id: 'pag-t020', sections: [sec([], { name: 4 })] }),
    ['section 1: "name" must be text'],
  );
});

test('validation: size, aspect, phone', () => {
  const one = (widget) =>
    checkContent(F, { version: 1, kind: 'page', id: 'pag-t021', sections: [sec([wgt(widget)])] });
  const of = (s) =>
    checkContent(F, { version: 1, kind: 'page', id: 'pag-t022', sections: [sec([], s)] });
  assert.deepEqual(
    one({
      size: 'aspect',
      aspect: '4:5',
      phone: { col: 1, span: 12, row: 1, rows: 3 },
    }),
    [],
  );
  const where = 'section 1, widget 1 (Text)';
  assert.deepEqual(one({ size: 'big' }), [`${where}: "size" must be auto, aspect, rows`]);
  assert.deepEqual(one({ size: 'aspect' }), [`${where}: "aspect" must be a ratio like "4:5"`]);
  // placements are gone: `place` is left out of an area
  assert.deepEqual(one({ phone: { place: 'pinned' } }), [
    `${where}: "layout.phone.place" must be left out (area and link only)`,
  ]);
  assert.deepEqual(one({ phone: { col: 56, span: 6, row: 1 } }), [
    `${where}: "layout.phone" must end by column 60 (col 56 + span 6)`,
  ]);
  assert.match(one({ phone: { col: 1 } })[0], /"layout.phone.span" must be a whole number/);
  assert.deepEqual(of({ height: 'full' }), []);
  assert.deepEqual(of({ height: 'aspect', phone: { spacing: { top: 3 } } }), [
    'section 1: "height" must be one of custom, auto, third, half, full',
    `section 1: "phone" must be an object { height, rows: { min } } (the phone's height and rows)`,
  ]);
});

test('ops: widget settings, a phone area of its own, reset; one undo each', () => {
  const store = createStore();
  const a = { id: 'wdg-aaaa', type: 'text', layout: { base: { col: 1, span: 24, row: 1 } } };
  const widget = { id: 'wdg-bbbb', type: 'text', layout: { base: { col: 1, span: 24, row: 11 } } };
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t023', sections: [sec([a, widget])] } });
  const widgets = () => store.current[F].sections[0].widgets;

  setWidget(store, F, 0, 0, { size: 'aspect', aspect: '3:2' });
  assert.deepEqual([widgets()[0].size, widgets()[0].aspect], ['aspect', '3:2']);
  setWidget(store, F, 0, 0, { size: undefined, aspect: undefined });
  assert.ok(!('size' in widgets()[0]) && !('aspect' in widgets()[0]));

  // a move on the phone: its own phone area (still following the one before it in the default
  // stack, its gap where it was put); the others keep their stacked places as their own
  placePhone(store, F, 0, 1, { col: 49, span: 20, row: 1, rows: 10 });
  assert.deepEqual(widgets()[1].layout.phone, {
    col: 49,
    span: 12,
    link: { to: 'wdg-aaaa', gap: -1 }, // a follower stores no row: it sits under wdg-aaaa
  });
  assert.deepEqual(widgets()[0].layout.phone, { col: 1, span: 60, row: 1 });
  placePhone(store, F, 0, 0, { col: 1, span: 30, row: 2, rows: 5 });
  assert.deepEqual(flat(widgets()[0]).pos, { col: 1, span: 24, row: 1 }); // the desktop is untouched

  assert.equal(resetPhone(store, F, 0), true);
  assert.ok(widgets().every((x) => !('phone' in x.layout)));
  assert.equal(resetPhone(store, F, 0), false); // nothing to reset
  store.undo();
  assert.ok(widgets().every((x) => x.layout.phone));

  setSection(store, F, 0, { height: 'third', name: 'Intro' });
  setSection(store, F, 0, { height: 'custom', rows: { min: 24 } });
  assert.deepEqual(checkContent(F, store.current[F]), []);
  store.undo();
  assert.equal(store.current[F].sections[0].height, 'third');
  assert.ok(!('rows' in store.current[F].sections[0]));
  setSection(store, F, 0, { height: 'auto', name: undefined });
  assert.ok(!('name' in store.current[F].sections[0]));
  assert.ok(!('height' in store.current[F].sections[0])); // fit: the default, left out
  assert.deepEqual(checkContent(F, store.current[F]), []);
});

test('custom rows: widget moves only grow them; the bottom edge sets them; phone rows own', () => {
  const store = createStore();
  const a = {
    id: 'wdg-aaaa',
    type: 'text',
    size: 'rows',
    layout: { base: { col: 1, span: 24, row: 1, rows: 10 } },
  };
  store.load({
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-t024',

      sections: [sec([a], { height: 'custom', rows: { min: 50 } })],
    },
  });
  const s = () => store.current[F].sections[0];
  const vars = /^--rows:50;--mrows:\d+;--minrows:50;--mminrows:25$/;
  // moved inside its rows (desktop, phone): still 50 rows, not its content's
  placeWidget(store, F, 0, 0, { col: 5, span: 24, row: 3, rows: 10 }, undefined, {
    flow: { 'wdg-aaaa': a.layout.base },
    rows: 12,
  });
  assert.match(sectionVars(s()), vars);
  placePhone(store, F, 0, 0, { col: 1, span: 30, row: 2, rows: 5 }, { rows: 6 });
  assert.match(sectionVars(s()), vars);
  assert.ok(!('phone' in s()));
  // dragged past its bottom: its rows become the content's, in the move's one undo step
  placeWidget(store, F, 0, 0, { col: 5, span: 24, row: 55, rows: 10 });
  assert.equal(s().rows.min, 64);
  // a flowed follower lower than the stored areas show: the overlay's rows count
  placeWidget(store, F, 0, 0, { col: 5, span: 24, row: 50, rows: 10 }, undefined, { rows: 70 });
  assert.equal(s().rows.min, 70);
  // moved back up: the rows stay (empty space)
  placeWidget(store, F, 0, 0, { col: 5, span: 24, row: 1, rows: 10 });
  assert.equal(s().rows.min, 70);
  store.undo();
  store.undo();
  assert.equal(s().rows.min, 64);
  store.undo();
  assert.equal(s().rows.min, 50);
  assert.equal(s().widgets[0].layout.base.row, 3);

  // the phone: its own rows, the desktop's untouched
  placePhone(store, F, 0, 0, { col: 1, span: 30, row: 30, rows: 5 }, { rows: 34 });
  assert.equal(s().phone.rows.min, 34);
  assert.equal(s().rows.min, 50);
  assert.match(sectionVars(s()), /--minrows:50;--mminrows:34$/);
  placePhone(store, F, 0, 0, { col: 1, span: 30, row: 1, rows: 5 });
  assert.equal(s().phone.rows.min, 34);

  // the bottom edge / Rows field: the desktop's, or the phone's own (never the other)
  assert.equal(setSectionRows(store, F, 0, 72), true);
  assert.deepEqual([s().rows.min, s().phone.rows.min], [72, 34]);
  assert.equal(setSectionRows(store, F, 0, 72), false);
  setSectionRows(store, F, 0, 20, { phone: true });
  assert.deepEqual([s().rows.min, s().phone.rows.min], [72, 20]);
  assert.equal(setSectionRows(store, F, 0, 5000), true);
  assert.equal(s().rows.min, 999);
  store.undo();
  assert.equal(s().rows.min, 72);
  assert.deepEqual(checkContent(F, store.current[F]), []);
  // no phone rows of its own: half, rounded up
  setSection(store, F, 0, { phone: undefined });
  assert.match(sectionVars(s()), /--mminrows:36$/);
  setSection(store, F, 0, { height: 'auto', rows: undefined });
  assert.equal(setSectionRows(store, F, 0, 40), false); // not custom
  assert.equal(setSectionRows(store, F, 0, 40, { phone: true }), false);
  // fit / other heights never grow
  placeWidget(store, F, 0, 0, { col: 5, span: 24, row: 80, rows: 10 });
  assert.ok(!('rows' in s()));
});

test('phone height: validation', () => {
  const of = (more) =>
    checkContent(F, { version: 1, kind: 'page', id: 'pag-t025', sections: [sec([], more)] });
  assert.deepEqual(of({ height: 'custom', rows: { min: 30 }, phone: { rows: { min: 12 } } }), []);
  assert.deepEqual(of({ phone: { height: 'half' } }), []);
  assert.deepEqual(of({ phone: { height: 'custom', rows: { min: 9 } } }), []);
  assert.deepEqual(of({ height: 'custom', rows: { min: 30 }, phone: { height: 'custom' } }), []);
  assert.deepEqual(of({ phone: { rows: { min: 12 } } }), [
    'section 1: "phone.rows" must be left out unless the phone height is custom',
  ]);
  assert.deepEqual(
    of({ height: 'custom', rows: { min: 30 }, phone: { height: 'auto', rows: { min: 4 } } }),
    ['section 1: "phone.rows" must be left out unless the phone height is custom'],
  );
  assert.deepEqual(of({ phone: { height: 'custom' } }), [
    'section 1: "phone.rows.min" must be a whole number of rows from 1 (a custom phone height)',
  ]);
  assert.deepEqual(of({ height: 'custom', rows: { min: 30 }, phone: { rows: { min: 0 } } }), [
    'section 1: "phone.rows.min" must be a whole number of rows from 1 to 999',
  ]);
  assert.deepEqual(of({ phone: { height: 'tall' } }), [
    'section 1: "phone.height" must be one of custom, auto, third, half, full',
  ]);
  assert.equal(of({ height: 'custom', rows: { min: 30 }, phone: { spacing: {} } }).length, 1);
});

test('phone height: its own, the desktop untouched; reset; rows, line and growth follow it', () => {
  const store = createStore();
  const a = {
    id: 'wdg-aaaa',
    type: 'text',
    size: 'rows',
    layout: { base: { col: 1, span: 24, row: 1, rows: 10 } },
  };
  store.load({
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-t026',

      sections: [sec([a], { height: 'custom', rows: { min: 40 } })],
    },
  });
  const s = () => store.current[F].sections[0];
  // unset: the desktop's (custom: half its rows)
  assert.equal(phoneHeightOf(s()), 'custom');
  assert.equal(sectionClass(s()), 'sec sec--h-custom');
  assert.match(sectionVars(s()), /--mminrows:20$/);
  // phone: half the screen; the desktop stays custom 40
  assert.equal(setPhoneHeight(store, F, 0, 'half'), true);
  assert.deepEqual(s().phone, { height: 'half' });
  assert.equal(s().rows.min, 40);
  assert.equal(sectionClass(s()), 'sec sec--h-custom sec--mh-half');
  assert.equal(sectionVars(s()), '--rows:40;--mrows:25;--minrows:40'); // stacked full width: 10 rows over 24 columns, 25 over 60
  // not custom on the phone: no phone rows from the line, a phone drag doesn't grow anything
  assert.equal(setSectionRows(store, F, 0, 30, { phone: true }), false);
  placePhone(store, F, 0, 0, { col: 1, span: 30, row: 50, rows: 5 }, { rows: 54 });
  assert.deepEqual(s().phone, { height: 'half' });
  // phone custom: rows to start from (the desktop's halved); the line and growth edit them
  setPhoneHeight(store, F, 0, 'custom');
  assert.deepEqual(s().phone, { height: 'custom', rows: { min: 20 } });
  assert.equal(sectionClass(s()), 'sec sec--h-custom sec--mh-custom');
  setSectionRows(store, F, 0, 33, { phone: true });
  assert.equal(s().phone.rows.min, 33);
  placePhone(store, F, 0, 0, { col: 1, span: 30, row: 60, rows: 5 }, { rows: 64 });
  assert.equal(s().phone.rows.min, 64);
  assert.equal(s().rows.min, 40);
  assert.deepEqual(checkContent(F, store.current[F]), []);
  // the desktop fit: the phone keeps its own custom height and rows
  setSection(store, F, 0, { height: 'auto', rows: undefined });
  assert.deepEqual(s().phone, { height: 'custom', rows: { min: 64 } });
  assert.equal(sectionClass(s()), 'sec sec--mh-custom');
  assert.match(sectionVars(s()), /^--rows:10;--mrows:64;--mminrows:64$/);
  assert.deepEqual(checkContent(F, store.current[F]), []);
  // reset: the phone follows the desktop (fit): its rows go too
  assert.equal(setPhoneHeight(store, F, 0, undefined), true);
  assert.ok(!('phone' in s()));
  assert.equal(sectionClass(s()), 'sec');
  assert.equal(setPhoneHeight(store, F, 0, undefined), false);
  // one undo step each
  store.undo();
  assert.deepEqual(s().phone, { height: 'custom', rows: { min: 64 } });
  store.undo();
  assert.equal(s().height, 'custom');
  // a phone custom height without desktop rows: from its phone content
  setSection(store, F, 0, { height: 'third', rows: undefined, phone: undefined });
  setPhoneHeight(store, F, 0, 'custom');
  assert.equal(s().phone.rows.min, 64); // its phone content (the widget at phone row 60)
  assert.deepEqual(checkContent(F, store.current[F]), []);
});

test('layout: phone null hides a widget on phones; no stored grid; auto widgets store no rows', () => {
  const hidden = wgt({ phone: null });
  assert.match(widgetClass(hidden), / wgt--m-hidden$/);
  const page = (more, widgets = [wgt()]) =>
    checkContent(F, { version: 1, kind: 'page', id: 'pag-t030', sections: [sec(widgets)], ...more });
  assert.deepEqual(page({}, [hidden]), []);
  assert.deepEqual(page({ grid: 120 }), ['"grid" must be left out: the page grid is always 120']);
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t031', sections: [sec([wgt()])] } });
  setWidget(store, F, 0, 0, { size: 'rows', rows: 7 });
  assert.equal(store.current[F].sections[0].widgets[0].layout.base.rows, 7);
  setWidget(store, F, 0, 0, { size: undefined });
  assert.ok(!('rows' in store.current[F].sections[0].widgets[0].layout.base));
});

// the Button in Eeliya's report: Auto with a phone area of its own (no rows: an auto widget's
// are measured), then Rows. Its phone area kept no rows, the page failed its check
// ('"layout.phone.rows" must be a whole number from 1') and every preview render of it failed:
// a Text pick (Wrap) never showed
test('auto to Rows: a phone area of its own gets its rows; the page passes its check', () => {
  const button = (more = {}) => ({
    id: 'wdg-ab4e',
    type: 'button',
    label: 'Email me',
    layout: { base: { col: 60, span: 12, row: 1 }, phone: { col: 1, span: 20, row: 1 } },
    ...more,
  });
  const page = (widget) => ({ version: 1, kind: 'page', id: 'pag-t090', sections: [sec([widget])] });
  const load = (widget) => {
    const store = createStore();
    store.load({ [F]: page(widget) });
    return { store, widget: () => store.current[F].sections[0].widgets[0] };
  };
  // the size pick (Layout tab's Rows, the tag's Auto toggle)
  let s = load(button());
  setWidget(s.store, F, 0, 0, { size: 'rows', rows: 7 });
  assert.deepEqual(s.widget().layout.base, { col: 60, span: 12, row: 1, rows: 7 });
  // its desktop box at its phone width: 7 rows x 20 / 12 columns
  assert.deepEqual(s.widget().layout.phone, { col: 1, span: 20, row: 1, rows: 12 });
  assert.deepEqual(checkContent(F, s.store.current[F]), []);
  // Aspect: the desktop rows halved
  s = load(button());
  setWidget(s.store, F, 0, 0, { size: 'aspect', aspect: '3:1', rows: 7 });
  assert.equal(s.widget().layout.phone.rows, 4);
  assert.deepEqual(checkContent(F, s.store.current[F]), []);
  // its height dragged on the desktop (placeWidget's size 'rows': Auto height off)
  s = load(button());
  placeWidget(s.store, F, 0, 0, { col: 60, span: 27, row: 1, rows: 11 }, undefined, {
    size: 'rows',
  });
  assert.deepEqual(s.widget().layout.phone, { col: 1, span: 20, row: 1, rows: 8 });
  assert.deepEqual(checkContent(F, s.store.current[F]), []);
  // a link-only phone layout stays link-only (no area: it has nothing to size)
  const store = createStore();
  const lead = { id: 'wdg-lead', type: 'text', layout: { base: { col: 1, span: 12, row: 1 } } };
  const linked = button({
    layout: { base: { col: 1, span: 12, row: 9 }, phone: { link: { to: 'wdg-lead', gap: 2 } } },
  });
  store.load({ [F]: { ...page(lead), sections: [sec([lead, linked])] } });
  setWidget(store, F, 0, 1, { size: 'rows', rows: 3 });
  assert.deepEqual(store.current[F].sections[0].widgets[1].layout.phone, {
    link: { to: 'wdg-lead', gap: 2 },
  });
  assert.deepEqual(checkContent(F, store.current[F]), []);
  // back to Auto: no rows anywhere
  s = load(
    button({
      size: 'rows',
      layout: {
        base: { col: 60, span: 12, row: 1, rows: 7 },
        phone: { col: 1, span: 20, row: 1, rows: 12 },
      },
    }),
  );
  setWidget(s.store, F, 0, 0, { size: undefined });
  assert.ok(!('rows' in s.widget().layout.base) && !('rows' in s.widget().layout.phone));
});

test('fitRows: rows that are not whole numbers from 1 are made whole; Auto keeps none', () => {
  const w = (size, base, phone) => ({ id: 'wdg-aaaa', type: 'text', size, layout: { base, phone } });
  const at = { col: 1, span: 30, row: 1 };
  const m = { col: 1, span: 60, row: 1 };
  for (const bad of [0, -2, 2.5, NaN, null, undefined, '3']) {
    const x = fitRows(w('rows', { ...at, rows: 6 }, { ...m, rows: bad }));
    assert.equal(x.layout.phone.rows, 12, String(bad)); // 6 x 60 / 30
    const y = fitRows(w('rows', { ...at, rows: bad }, { ...m }));
    assert.ok(Number.isInteger(y.layout.base.rows) && y.layout.base.rows >= 1, String(bad));
  }
  assert.equal(fitRows(w('rows', { ...at, rows: 6 }, { ...m, rows: 3 })).layout.phone.rows, 3);
  assert.equal(fitRows(w('rows', { ...at, rows: 6.6 }, { ...m })).layout.base.rows, 7);
  assert.ok(!('rows' in fitRows(w(undefined, { ...at }, { ...m })).layout.phone));
});

test('a phone area that leaves its rows out: derived (renders), still checked when given', () => {
  const widget = (phone) => ({
    id: 'wdg-aaaa',
    type: 'text',
    size: 'rows',
    layout: { base: { col: 1, span: 30, row: 1, rows: 6 }, phone },
  });
  const one = (phone) =>
    checkContent(F, { version: 1, kind: 'page', id: 'pag-t091', sections: [sec([widget(phone)])] });
  // saved before the fix: left out is fine, its rows are its desktop box at its phone width
  assert.deepEqual(one({ col: 1, span: 30, row: 1 }), []);
  assert.deepEqual(phoneAreaOf(widget({ col: 1, span: 30, row: 2 })), {
    col: 1,
    span: 30,
    row: 2,
    rows: 6,
  });
  assert.match(widgetVars(widget({ col: 1, span: 30, row: 2 })), /--mrs:6$/);
  for (const bad of [0, 1.5, 'x'])
    assert.deepEqual(one({ col: 1, span: 30, row: 1, rows: bad }), [
      'section 1, widget 1 (Text): "layout.phone.rows" must be a whole number from 1',
    ]);
  // the desktop's rows are still needed
  assert.deepEqual(
    checkContent(F, {
      version: 1,
      kind: 'page',
      id: 'pag-t092',
      sections: [sec([{ ...widget(), layout: { base: { col: 1, span: 30, row: 1 } } }])],
    }),
    ['section 1, widget 1 (Text): "layout.base.rows" must be a whole number from 1'],
  );
});
