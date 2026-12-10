// Add widget: where a new widget goes and its size (Auto or rows); the add waits for the preview.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStore } from '../src/editor/store.js';
import { addSection, addWidget, duplicateWidgets } from '../src/editor/layout-ops.js';
import { COLS, baseOf, settledAreas } from '../src/render/layout/index.js';
import { checkContent } from '../src/render/validate.js';

const F = 'pages/pag-home.json';
const fresh = () => {
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t145', sections: [] } });
  return store;
};
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const FT = 'content/pages/t.json';

test('an added Hero: all columns, 68 rows (Rows); other widgets still 40 × 6', () => {
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t143', sections: [] } });
  addSection(store, F);
  const hero = addWidget(store, F, 0, 'hero');
  assert.deepEqual(hero.layout.base, { col: 1, span: COLS, row: 1, rows: 68 });
  assert.equal(hero.size, 'rows');
  const text = addWidget(store, F, 0, 'image');
  assert.equal(text.layout.base.span, 40);
  assert.equal(text.layout.base.rows, 6);
  addSection(store, F, 'hero');
  assert.equal(store.current[F].sections[1].widgets[0].layout.base.span, COLS);
  // an empty Hero (no image, no name) is valid content and renders
  assert.deepEqual(checkContent(F, store.current[F]), []);
});

test('added widgets: col 1, below the lowest one as shown, never on top of each other', () => {
  const store = fresh();
  addSection(store, F, 'image');
  const sec = () => store.current[F].sections[0];
  // the first one is an auto text at row 12 whose content takes 28 rows in the preview
  sec().widgets[0].size = undefined;
  sec().widgets[0].layout.base = { col: 1, span: 64, row: 12 };
  const first = sec().widgets[0].id;
  const shown = { [first]: { row: 12, rows: 28 } };
  const a = addWidget(store, F, 0, 'image', { shown });
  // it lands on row 40, under the first one as shown: it follows it (no row of its own, #56)
  assert.deepEqual([baseOf(a).col, baseOf(a).row, baseOf(a).link], [1, undefined, { to: first, gap: 0 }]);
  shown[a.id] = { row: 40, rows: 6 };
  const widget = addWidget(store, F, 0, 'image', { shown });
  assert.deepEqual(baseOf(widget).link, { to: a.id, gap: 0 }); // under a (6 rows): row 46
  shown[widget.id] = { row: 46, rows: 6 };
  const c = addWidget(store, F, 0, 'image', { shown: { ...shown, bogus: { row: 1, rows: 'x' } } });
  assert.deepEqual(baseOf(c).link, { to: widget.id, gap: 0 });
  assert.deepEqual(checkContent(F, store.current[F]), []);
});

test('added text, button, form, lists: Auto (no rows); image and hero as before', () => {
  const store = createStore();
  store.load({ [FT]: { version: 1, kind: 'page', id: 'pag-t047', sections: [] } });
  addSection(store, FT, 'text');
  for (const t of ['button', 'form', 'list', 'image', 'hero']) addWidget(store, FT, 0, t);
  const ws = store.current[FT].sections[0].widgets;
  const by = Object.fromEntries(ws.map((w) => [w.type, w]));
  for (const t of ['text', 'button', 'form', 'list']) {
    assert.equal(by[t].size, undefined, t);
    assert.equal(by[t].layout.base.rows, undefined, t);
  }
  assert.equal(by.image.size, 'rows');
  assert.equal(by.image.layout.base.rows, 6);
  assert.equal(by.hero.layout.base.rows, 68);
  // stacked, never on one row: each follows the one above it
  const rows = [...settledAreas(ws).values()].map((p) => p.row);
  assert.equal(new Set(rows).size, rows.length);
  assert.deepEqual(checkContent(FT, store.current[FT]), []);
});

test('Add widget waits for the preview to settle; Auto measured, not its stored --rs', () => {
  const panel = read('src/editor/svelte/ContentPanel.svelte');
  assert.match(panel, /await hooks\.settled\(\);\s*selectWidgets\(\[addWidget\(/);
  const shown = read('src/editor/shown-rows.js'); // (the Duplicate button's too)
  assert.match(panel, /shownRowsIn\(/);
  assert.match(shown, /classList\.contains\('wgt--auto'\)\s*\?\s*0/);
  assert.match(shown, /getBoundingClientRect\(\)\.height \/ cell/);
  assert.match(read('src/editor/main.js'), /hooks\.settled = async/);
});

test('a new List starts on None (its empty state); a default source only when the site has it (F20)', () => {
  const store = fresh();
  addSection(store, F);
  assert.equal(addWidget(store, F, 0, 'list').source, undefined);
  store.load({ ...store.current, 'sources/people.json': { version: 1, items: [] } });
  assert.equal(addWidget(store, F, 0, 'list').source, undefined);
});

test('the widget pop-up stays closed after the user closes it (F14, F30)', () => {
  const ui = readFileSync(new URL('../src/editor/svelte/ui.svelte.js', import.meta.url), 'utf8');
  assert.match(ui, /export function autoPopup\(\) \{[\s\S]*?if \(!ui\.popupShut\)[\s\S]*?ui\.popup = true;/);
  assert.match(ui, /export function openPopup\(\) \{[\s\S]*?ui\.popup = true;\s*ui\.popupShut = false;/);
  assert.match(
    ui,
    /export function dismissWidgetPopup\(\) \{\s*closeWidgetPopup\(\);\s*ui\.popupShut = true;/,
  );
  const cp = readFileSync(
    new URL('../src/editor/svelte/ContentPanel.svelte', import.meta.url),
    'utf8',
  );
  assert.match(cp, /onclose=\{dismissWidgetPopup\}/);
});

test('a duplicate is offset from the original as shown, not stacked below the section (F45)', () => {
  const store = fresh();
  addSection(store, F, 'image');
  const sec = () => store.current[F].sections[0];
  sec().widgets[0].size = undefined; // an auto text at row 12, 28 rows tall in the preview
  sec().widgets[0].layout.base = { col: 1, span: 64, row: 12 };
  const id = sec().widgets[0].id;
  const [copy] = duplicateWidgets(store, F, 0, [id], { shown: { [id]: { row: 12, rows: 28 } } });
  const placed = baseOf(sec().widgets.find((w) => w.id === copy));
  assert.equal(placed.col, 3);
  assert.equal(placed.row, 14); // shown row 12 + 2, not below its 28-row height
  // no preview: offset from the stored row
  const [again] = duplicateWidgets(store, F, 0, [id]);
  const next = baseOf(sec().widgets.find((w) => w.id === again));
  assert.equal(next.col, 3);
  assert.equal(next.row, 14);
});

test('a Contact form or Button added on a Dutch site has Dutch texts (F62)', () => {
  const store = createStore();
  const page = {
    version: 1,
    kind: 'page',
    id: 'pag-t048',
    sections: [{ id: 'sec-aaaa', widgets: [] }],
  };
  store.load({ [FT]: page, 'site.json': { version: 1, name: 'X', lang: 'nl' } });
  const form = addWidget(store, FT, 0, 'form');
  assert.equal(form.title, 'Neem contact op');
  assert.equal(form.submit, 'Verstuur');
  assert.ok(form.fields.some((f) => f.name === 'email' && f.type === 'email'));
  assert.equal(addWidget(store, FT, 0, 'button').label, 'Knop');
  assert.deepEqual(checkContent(FT, store.current[FT]), []);
  // another language: the defaults
  store.load({ 'site.json': { version: 1, name: 'X', lang: 'en' } });
  assert.equal(addWidget(store, FT, 0, 'form').title, 'Get in touch');
  const btn = addWidget(store, FT, 0, 'button');
  assert.equal(btn.label, 'Button');
  assert.equal(btn.config?.link?.href, '');
});

test('a new Text is two thirds wide, not a third (F47)', () => {
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t144', sections: [] } });
  addSection(store, F);
  assert.equal(addWidget(store, F, 0, 'text').layout.base.span, 80);
  assert.equal(addWidget(store, F, 0, 'image').layout.base.span, 40);
});

test('a new List is all columns wide, its tiles a useful size (F81)', () => {
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t144', sections: [] } });
  addSection(store, F);
  const list = addWidget(store, F, 0, 'list');
  assert.equal(list.layout.base.span, COLS);
  assert.equal(list.size, undefined); // Auto
});

test("a duplicate with a phone area of its own is offset on the phone grid too (G5)", () => {
  const store = fresh();
  addSection(store, F, 'image');
  const sec = () => store.current[F].sections[0];
  const id = sec().widgets[0].id;
  sec().widgets[0].layout.phone = { col: 1, span: 60, row: 12, rows: 20 };
  const [copy] = duplicateWidgets(store, F, 0, [id]);
  const phone = (w) => sec().widgets.find((x) => x.id === w).layout.phone;
  assert.equal(phone(copy).col, 1); // full width: no room to shift sideways
  assert.equal(phone(copy).row, 14);
  assert.equal(phone(copy).span, 60);
  // as the phone preview shows them: offset from the shown row
  const [again] = duplicateWidgets(store, F, 0, [id], {
    shownPhone: { [id]: { row: 12, rows: 20 }, [copy]: { row: 14, rows: 30 } },
  });
  assert.equal(phone(again).row, 14);
});
