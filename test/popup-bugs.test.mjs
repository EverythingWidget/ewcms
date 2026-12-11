// Two bugs: a deselected section kept its settings pop-up, and a widget row's line went to the
// middle of the whole card (its body too) instead of the middle of its head row.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadUi } from '../scripts/load-ui.mjs';
import { load, cleanup, document, window } from './helpers/dom.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

const rect = (left, top, width, height) => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
});
function at(el, r) {
  el.getBoundingClientRect = () => r;
  return el;
}
function add(parent, cls, attrs = {}) {
  const el = document.createElement('div');
  el.className = cls;
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  parent.appendChild(el);
  return el;
}

after(cleanup);

test("PopupConnector: a widget row's line starts at the middle of its head, not of the whole card", async () => {
  const { Component, mount, unmount, flushSync } = await load('controls/PopupConnector.svelte');
  globalThis.ResizeObserver ??= class {
    observe() {}
    disconnect() {}
  };
  globalThis.CSS ??= { escape: (s) => s };
  window.innerWidth = 1000;
  window.innerHeight = 800;
  // the panel, a row expanded (head 48px, body 88px under it), and the pop-up to its left
  const panel = at(add(document.body, 'app__panel'), rect(600, 0, 400, 800));
  const row = at(add(panel, 'widget-row__card', { 'data-widget-row': 'wdg-1' }), rect(612, 200, 376, 136));
  at(add(row, 'widget-row__head'), rect(612, 200, 376, 48));
  at(add(row, 'widget-row__body'), rect(612, 248, 376, 88));
  const pop = at(add(document.body, 'settings-popup'), rect(200, 100, 380, 500));
  at(add(pop, 'settings-popup__head'), rect(200, 100, 380, 56));
  const app = mount(Component, { target: document.body, props: { kind: 'widget', id: 'wdg-1' } });
  flushSync();
  const d = document.querySelector('svg.popup-connector path').getAttribute('d');
  const [, x, y] = d.match(/^M([\d.]+) ([\d.]+)/);
  assert.equal(+x, 612, "the row's left edge");
  assert.equal(+y, 224, "the head's middle (200 + 48 / 2), not the card's (268)");
  unmount(app);
  for (const el of [panel, pop]) el.remove();
});

test("a section's pop-up goes when the section is deselected (a click on the list's empty space)", async () => {
  const u = await loadUi();
  const { ui } = u;
  u.openSectionPopup('sec-2');
  assert.deepEqual([ui.section, ui.selSection], ['sec-2', 'sec-2']);
  u.deselectSections();
  assert.deepEqual([ui.section, ui.selSection, ui.selSections], [null, null, []]);
});

test('every way of deselecting, switching or removing a section ends its pop-up', async () => {
  const u = await loadUi();
  const { ui } = u;
  const open = () => u.openSectionPopup('sec-1');
  for (const [name, act] of [
    ['click on the empty preview / Esc', () => u.deselect()],
    ["a click on the list's empty space", () => u.deselectSections()],
    ['another section picked', () => u.selectSection('sec-2')],
    ['several sections picked', () => u.selectSections(['sec-1', 'sec-2'])],
    ['a widget picked', () => u.selectWidgets(['wdg-1'])],
    ["the toolbar's delete (selectSection(null))", () => u.selectSection(null)],
    ['the page or site part changes (clearSelection)', () => u.clearSelection()],
    ['the gear again', () => u.closeSectionPopup()],
  ]) {
    open();
    act();
    assert.equal(ui.section, null, `${name}: ui.section is null`);
  }
});

test('ContentPanel renders the section pop-up for the selected section only, and the line to the head', () => {
  const panel = read('src/editor/svelte/content/ContentPanel.svelte');
  assert.match(
    panel,
    /const popSection = \$derived\(\s*!ui\.widget &&\s*ui\.section &&\s*ui\.section === ui\.selSection &&\s*sections\.some/,
    'deselected or gone: no pop-up',
  );
  const con = read('src/editor/svelte/controls/PopupConnector.svelte');
  assert.match(con, /kind === 'section' \? '\.card__bar' : '\.widget-row__head'/);
  assert.doesNotMatch(con, /el\.getBoundingClientRect\(\)/, 'never the whole card');
});
