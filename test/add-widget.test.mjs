// Add widget: where a new widget goes and its size (Auto or rows); the add waits for the preview.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createStore } from '../src/editor/store.js';
import { addSection, addWidget, duplicateWidgets } from '../src/editor/layout-ops.js';
import { COLS, baseOf, settledAreas } from '../src/render/layout/index.js';
import { checkContent } from '../src/render/validate.js';
import { templateFile } from '../src/render/files.js';
import { cleanup, loadModule } from './helpers/dom.mjs';

const F = 'pages/pag-home.json';
const fresh = () => {
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t145', sections: [] } });
  return store;
};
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

test('a new List starts on None (its empty state); a default source only when the site has it (F20)', () => {
  const store = fresh();
  addSection(store, F);
  assert.equal(addWidget(store, F, 0, 'list').source, undefined);
  store.load({ ...store.current, 'sources/people.json': { version: 1, items: [] } });
  assert.equal(addWidget(store, F, 0, 'list').source, undefined);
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

test('the widget pop-up stays closed after the user closes it (F14, F30)', async () => {
  const { ui, autoPopup, openPopup, dismissWidgetPopup } = await loadModule('state/ui.svelte.js');
  try {
    autoPopup();
    assert.equal(ui.popup, true, 'a selection opens it by itself');
    dismissWidgetPopup();
    assert.equal(ui.popup, false);
    autoPopup();
    assert.equal(ui.popup, false, 'the next selection leaves it closed');
    openPopup();
    assert.equal(ui.popup, true, 'the user asking for it opens it again');
    dismissWidgetPopup();
    openPopup();
    autoPopup();
    assert.equal(ui.popup, true);
  } finally {
    cleanup();
  }
});

// #102 (moved from add-end-102.browser): a new widget is added at the end of the reading list,
// below the lowest widget as shown on Desktop, whichever view the preview is in; on phones, below
// the lowest phone widget when the section has a phone layout of its own. No other widget changes.
const fixturePage = (name) =>
  JSON.parse(readFileSync(new URL(`./fixtures/site-b/content/en/pages/${name}.json`, import.meta.url), 'utf8'));
const loadPage = (name) => {
  const store = createStore();
  store.load({ [F]: fixturePage(name) });
  return store;
};
const sectionOf = (store, at = 0) => store.current[F].sections[at];
const rowsOf = (store, at, phone) =>
  Object.fromEntries([...settledAreas(sectionOf(store, at).widgets, phone).entries()].map(([id, a]) => [id, a]));

test('adding a Text while the preview is on Phone: it follows the lowest widget as shown on Desktop and on Phone, last in the list', () => {
  const store = loadPage('pag-lyos');
  const before = structuredClone(sectionOf(store).widgets);
  // as the preview shows them: a Button much taller than stored is the lowest on Desktop, another on Phone
  const shown = { 'wdg-ab5i': { row: 40, rows: 30 }, 'wdg-ab2f': { row: 30, rows: 5 }, 'wdg-ab6y': { row: 38, rows: 2 } };
  const shownPhone = { 'wdg-ab4e': { row: 90, rows: 12 }, 'wdg-ab6y': { row: 60, rows: 4 } };
  const added = addWidget(store, F, 0, 'text', { shown, shownPhone });
  const list = sectionOf(store).widgets;
  assert.equal(list.at(-1).id, added.id, 'last in the section list');
  assert.deepEqual(baseOf(added).link, { to: 'wdg-ab5i', gap: 0 }, 'directly below the lowest widget on Desktop');
  assert.deepEqual(added.layout.phone.link, { to: 'wdg-ab4e', gap: 0 }, 'and below the lowest on Phone');
  assert.deepEqual(list.slice(0, -1), before, 'no other widget changes');
  assert.deepEqual(checkContent(F, store.current[F]), []);
});

test('adding on Desktop in a section without a phone layout of its own: the new widget is last on Phone too', () => {
  const store = loadPage('pag-boha');
  const at = 1; // the section with wdg-9phu
  const others = sectionOf(store, at).widgets.map((w) => w.id);
  const before = structuredClone(sectionOf(store, at).widgets);
  const added = addWidget(store, F, at, 'text', { shown: { 'wdg-9phu': { row: 1, rows: 6 } } });
  const list = sectionOf(store, at).widgets;
  assert.equal(list.at(-1).id, added.id, 'last in the section list');
  assert.equal(added.layout.phone, undefined, 'it has no phone layout of its own either');
  const phone = rowsOf(store, at, true);
  for (const id of others) assert.ok(phone[added.id].row > phone[id].row, `${added.id} is below ${id} on Phone`);
  assert.deepEqual(list.slice(0, -1), before, 'no other widget changes');
});

test('adding a widget in a template while the preview is on Phone: it follows the lowest widget as shown on Desktop', () => {
  const file = templateFile('tpl-t102');
  const store = createStore();
  const text = (id, extra) => ({ id, type: 'text', body: [{ style: 'paragraph', text: [{ t: id }] }], ...extra });
  store.load({
    [file]: {
      version: 1,
      kind: 'template',
      name: 'Card',
      sections: [
        {
          id: 'sec-t102',
          widgets: [
            text('wdg-t1a1', { layout: { base: { col: 1, span: 120, row: 1 } } }),
            text('wdg-t1a2', { layout: { base: { col: 1, span: 120, link: { to: 'wdg-t1a1', gap: 2 } } } }),
          ],
        },
      ],
    },
  });
  const before = structuredClone(store.current[file].sections[0].widgets);
  const shown = { 'wdg-t1a1': { row: 1, rows: 4 }, 'wdg-t1a2': { row: 7, rows: 3 } };
  const shownPhone = { 'wdg-t1a1': { row: 1, rows: 9 }, 'wdg-t1a2': { row: 12, rows: 6 } };
  const added = addWidget(store, file, 0, 'text', { shown, shownPhone });
  const list = store.current[file].sections[0].widgets;
  assert.equal(list.at(-1).id, added.id);
  assert.deepEqual(baseOf(added).link, { to: 'wdg-t1a2', gap: 0 });
  assert.deepEqual(list.slice(0, -1), before, 'no other widget changes');
});

// #104: the template add on Phone and in the reading list; adding on Desktop where the section has
// a phone layout of its own; duplicating with both views' rows.
test('adding a widget in a template whose widgets have a phone layout: last in the list, below the lowest widget on Phone as shown', () => {
  const file = templateFile('tpl-t104');
  const store = createStore();
  const text = (id, extra) => ({ id, type: 'text', body: [{ style: 'paragraph', text: [{ t: id }] }], ...extra });
  store.load({
    [file]: {
      version: 1,
      kind: 'template',
      name: 'Card',
      sections: [
        {
          id: 'sec-t104',
          widgets: [
            text('wdg-t4a1', { layout: { base: { col: 1, span: 120, row: 1 }, phone: { col: 1, span: 60, row: 1 } } }),
            text('wdg-t4a2', {
              layout: {
                base: { col: 1, span: 120, link: { to: 'wdg-t4a1', gap: 2 } },
                phone: { col: 1, span: 60, link: { to: 'wdg-t4a1', gap: 1 } },
              },
            }),
          ],
        },
      ],
    },
  });
  const before = structuredClone(store.current[file].sections[0].widgets);
  // Phone: the second is the lowest (it grew); Desktop: the first is, by a lot
  const shown = { 'wdg-t4a1': { row: 1, rows: 30 }, 'wdg-t4a2': { row: 33, rows: 3 } };
  const shownPhone = { 'wdg-t4a1': { row: 1, rows: 4 }, 'wdg-t4a2': { row: 6, rows: 20 } };
  const added = addWidget(store, file, 0, 'text', { shown, shownPhone });
  const list = store.current[file].sections[0].widgets;
  assert.equal(list.at(-1).id, added.id, 'last in the reading list');
  assert.deepEqual(baseOf(added).link, { to: 'wdg-t4a2', gap: 0 }, 'below the lowest on Desktop');
  assert.deepEqual(added.layout.phone.link, { to: 'wdg-t4a2', gap: 0 }, 'below the lowest on Phone');
  assert.deepEqual(list.slice(0, -1), before, 'no other widget changes');
});

test('adding on Desktop in a section that has a phone layout of its own: the new widget is last on Phone too, nothing else moves', () => {
  const store = loadPage('pag-lyos');
  const before = structuredClone(sectionOf(store).widgets);
  const others = before.map((w) => w.id);
  // only Desktop was measured (the preview is on Desktop): the Phone rows are the stored ones
  const shown = { 'wdg-ab5i': { row: 40, rows: 30 } };
  const added = addWidget(store, F, 0, 'text', { shown });
  const list = sectionOf(store).widgets;
  assert.equal(list.at(-1).id, added.id, 'last in the section list');
  assert.deepEqual(baseOf(added).link, { to: 'wdg-ab5i', gap: 0 }, 'below the lowest widget on Desktop as shown');
  const phone = rowsOf(store, 0, true);
  for (const id of others) assert.ok(phone[added.id].row >= phone[id].row + phone[id].rows, `${added.id} is below ${id} on Phone`);
  assert.deepEqual(list.slice(0, -1), before, 'no other widget changes');
  assert.deepEqual(checkContent(F, store.current[F]), []);
});

test('duplicating with both views measured: the copy is 2 rows below its original on Desktop and on Phone, and nothing else moves', () => {
  const store = loadPage('pag-lyos');
  const before = structuredClone(sectionOf(store).widgets);
  // as the preview shows them (not as stored): the original is lower on both views
  const shown = { 'wdg-ab0h': { row: 20, rows: 5 } };
  const shownPhone = { 'wdg-ab0h': { row: 50, rows: 7 } };
  const [copy] = duplicateWidgets(store, F, 0, ['wdg-ab0h'], { shown, shownPhone });
  const list = sectionOf(store).widgets;
  const made = list.find((w) => w.id === copy);
  assert.equal(baseOf(made).row, 22, 'Desktop: shown row 20 + 2');
  assert.equal(made.layout.phone.row, 52, 'Phone: shown row 50 + 2');
  assert.deepEqual(list.filter((w) => w.id !== copy), before, 'no other widget changes');
  assert.deepEqual(checkContent(F, store.current[F]), []);
});
