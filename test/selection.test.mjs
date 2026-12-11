// Selection: one kind at a time (sections or widgets), the pop-up opening on a single pick,
// list clicks, the quiet restore after a save, and the ui helpers every caller goes through.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { offscreen, popupStays } from '../src/editor/multi-select.js';
import { loadUi } from '../scripts/load-ui.mjs';


test('pop-up: a single click only selects; one selected swaps it, none or several close it', async () => {
  const { ui, selectWidgets } = await loadUi();
  selectWidgets(['wdg-1']);
  ui.popup = true;
  selectWidgets(['wdg-2']);
  assert.equal(ui.popup, true, 'one selected: the pop-up swaps to it');
  selectWidgets(['wdg-1', 'wdg-2']);
  assert.equal(ui.popup, false, 'several: it closes');
  ui.popup = true;
  selectWidgets([]);
  assert.equal(ui.popup, false, 'none: it closes');
  assert.equal(popupStays(1), true);
  assert.equal(popupStays(0), false);
  assert.equal(popupStays(2), false);
  // (the preview's pointer: the text's double click first, then the widget's pop-up)
});

test('list click selects in the preview, scrolled to only when out of view', () => {
  assert.equal(offscreen({ top: 10, bottom: 200 }, 600), false);
  assert.equal(offscreen({ top: -5, bottom: 200 }, 600), true);
  assert.equal(offscreen({ top: 500, bottom: 700 }, 600), true);
});

test('selecting a section clears any widget selection and closes the pop-up; and back', async () => {
  const { ui, selectWidgets, selectSection } = await loadUi();
  selectWidgets(['wdg-1']);
  ui.popup = true;
  selectSection('sec-2');
  assert.equal(ui.selSection, 'sec-2');
  assert.equal(ui.widget, null);
  assert.deepEqual([...ui.multi], []);
  assert.equal(ui.popup, false);
  selectWidgets(['wdg-1', 'wdg-2']);
  selectSection('sec-1');
  assert.deepEqual([...ui.multi], []);
  selectWidgets(['wdg-3']);
  assert.equal(ui.selSection, null);
  assert.equal(ui.widget, 'wdg-3');
});

test('sections or widgets: selecting one kind clears the other', async () => {
  const { ui, selectSections, selectWidgets } = await loadUi();
  selectWidgets(['wdg-1', 'wdg-2']);
  selectSections(['sec-1', 'sec-2'], 'sec-1');
  assert.deepEqual(
    [ui.multi, ui.widget, ui.selSections, ui.selSection],
    [[], null, ['sec-1', 'sec-2'], 'sec-1'],
  );
  selectWidgets(['wdg-1']);
  assert.deepEqual([ui.selSections, ui.selSection, ui.widget], [[], null, 'wdg-1']);
  selectSections(['sec-3']);
  assert.deepEqual([ui.selSections, ui.selSection, ui.widget], [[], 'sec-3', null]);
});

test("a save's reload restores the selection quietly: no pop-up opens", async () => {
  const { ui, pickElement } = await loadUi();
  const el = { dataset: { edit: 'pages/pag-home.json#/title' } };
  pickElement(el, 'text', { quiet: true });
  assert.deepEqual(ui.selection, { edit: 'pages/pag-home.json#/title', quiet: true });
  assert.deepEqual(ui.picked, { el, kind: 'text' });
  pickElement(el, 'text');
  assert.deepEqual(ui.selection, { edit: 'pages/pag-home.json#/title' });
});

test('Esc and the panels select through the ui helpers', async () => {
  const { ui, deselect, selectText } = await loadUi();
  Object.assign(ui, { widget: 'wdg-1', multi: ['wdg-1', 'wdg-2'], section: 'sec-1', selSection: 'sec-1' });
  Object.assign(ui, { selSections: ['sec-1', 'sec-2'], link: 'wdg-2', anchor: 'wdg-1' });
  selectText('pages/pag-home.json#/title');
  deselect();
  assert.deepEqual(
    [ui.selection, ui.widget, ui.multi, ui.section, ui.selSection, ui.selSections, ui.link],
    [null, null, [], null, null, [], null],
  );
  assert.equal(ui.anchor, 'wdg-1', 'the Shift-click anchor stays');
  selectText('pages/pag-home.json#/title', { quiet: true });
  assert.deepEqual(ui.selection, { edit: 'pages/pag-home.json#/title', quiet: true });
});

test('the pop-up and section helpers: open, close, show, deselect sections, clear anim', async () => {
  const u = await loadUi();
  const { ui } = u;
  u.selectWidgets(['wdg-1']);
  u.openPopup();
  assert.equal(ui.popup, true);
  u.selectText('pages/pag-home.json#/title');
  u.closeWidgetPopup();
  assert.deepEqual([ui.popup, ui.selection, ui.widget], [false, null, 'wdg-1'], 'the widget stays');
  u.openPopup();
  u.closePopup();
  assert.deepEqual([ui.popup, ui.widget], [false, 'wdg-1']);
  u.openSectionPopup('sec-2');
  assert.deepEqual([ui.section, ui.selSection, ui.widget, ui.popup], ['sec-2', 'sec-2', null, false]);
  u.closeSectionPopup();
  assert.deepEqual([ui.section, ui.selSection], [null, 'sec-2'], 'the section stays selected');
  u.selectSections(['sec-1', 'sec-2']);
  u.deselectSections();
  assert.deepEqual([ui.selSection, ui.selSections], [null, []]);
  u.selectWidgets(['wdg-1', 'wdg-2']);
  u.showWidget('wdg-3', true);
  assert.deepEqual(
    [ui.widget, ui.popup, ui.multi],
    ['wdg-3', true, ['wdg-1', 'wdg-2']],
    'only those two',
  );
  u.showWidget(null, false);
  assert.deepEqual([ui.widget, ui.popup], [null, false]);
  ui.anim = { id: 'a' };
  u.clearAnim();
  assert.equal(ui.anim, null);
  u.setMod(true);
  assert.equal(ui.mod, true);
  u.setMod(false);
  assert.equal(ui.mod, false);
});

test('pick, hover and peek: the preview and panel sides kept apart', async () => {
  const u = await loadUi();
  const { ui } = u;
  const el = { dataset: { edit: 'f#/a' } };
  u.hoverElement(el);
  assert.deepEqual(ui.hoverEl, el);
  u.pickElement(el, 'text');
  u.clearPick();
  assert.deepEqual([ui.picked, ui.hoverEl, ui.selection], [null, null, null]);
  u.peekSection('sec-1', 'panel');
  u.peekSection(null, 'preview');
  assert.deepEqual(ui.peek, { id: 'sec-1', from: 'panel' }, "the other side's leave keeps it");
  u.peekSection(null, 'panel');
  assert.equal(ui.peek, null);
  u.hotWidget('wdg-1', 'preview');
  u.hotWidget(null, 'panel');
  assert.deepEqual(ui.hot, { id: 'wdg-1', from: 'preview' });
  u.hotWidget(null, 'preview');
  assert.equal(ui.hot, null);
  u.selectWidgets(['wdg-1']);
  u.selectLink('wdg-1');
  u.pickElement(el, 'text');
  u.clearSelection();
  assert.deepEqual([ui.widget, ui.link, ui.selection, ui.picked], [null, null, null, null]);
});

test('openElement (a row in the Sections tree) opens its motion editor, the widget stays', async () => {
  const { ui, openElement, clearAnim, selectWidgets } = await loadUi();
  ui.panel = 'pages';
  ui.mode = 'edit';
  ui.pageTab = 'sections';
  selectWidgets(['wdg-2']);
  // an element (not a plain object: $state keeps it as it is, as a DOM node)
  const el = new (class {
    dataset = { anim: 'a1', animKey: 'k1' };
    closest = () => ({ dataset: { widget: 'wdg-1' } });
  })();
  openElement(el);
  assert.equal(ui.anim.el, el);
  assert.equal(ui.anim.id, 'a1');
  assert.equal(ui.anim.key, 'k1');
  assert.equal(ui.widget, 'wdg-2', 'the widget selection stays');
  openElement(el); // its row again: closed
  assert.equal(ui.anim, null);
  openElement(el);
  clearAnim();
  assert.equal(ui.anim, null);
});
