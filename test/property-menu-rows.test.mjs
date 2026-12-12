// #99 (moved from property-menu-rows.browser): the Property menu's drill-in rows (a Data sets row,
// an item row) open the next level by click and by Enter, stay menu items, and ↑/↓ move between
// them and the field rows. The real toolbar is mounted on fixture site-b.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, mountToolbar } from './helpers/toolbar-mount.mjs';
import { document, window } from './helpers/dom.mjs';

after(cleanup);

const open = async () => {
  const t = await mountToolbar({ path: '/photography/people/noor-vermeer/', id: 'wdg-uzz2', rich: {} });
  t.click(t.q('.widget-toolbar__property'));
  const pop = t.q('.widget-toolbar__pop');
  const rows = (text) => [...pop.querySelectorAll('[role=menuitem]')].filter((r) => r.textContent.includes(text));
  // a key on the element that has focus, as the browser does it: Enter on a button is a click
  const press = (el, key) => {
    const e = new window.Event('keydown', { bubbles: true, cancelable: true });
    e.key = key;
    el.dispatchEvent(e);
    if (key === 'Enter' && !e.defaultPrevented && el.tagName === 'BUTTON') el.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
    t.flushSync();
  };
  const focused = () => document.activeElement?.textContent.replace(/\s+/g, ' ').trim() ?? '';
  return { ...t, pop, rows, press, focused };
};

test('clicking a Data sets row opens that set; clicking an item row opens its fields; the drill-in rows are menu items', async () => {
  const m = await open();
  assert.equal(m.rows('people').length, 1, 'the Data sets row is a menu item');
  m.click(m.rows('people')[0]);
  assert.equal(m.rows('{people.@count}').length, 1);
  assert.equal(m.rows('noor-vermeer').length, 1, 'the item row is a menu item');
  m.click(m.rows('noor-vermeer')[0]);
  assert.equal(m.rows('{people.noor-vermeer.title}').length, 1);
});

test('Enter on a focused Data sets row opens that set; Enter on a focused item row opens its fields', async () => {
  const m = await open();
  m.rows('people')[0].focus();
  m.press(m.rows('people')[0], 'Enter');
  assert.equal(m.rows('{people.@count}').length, 1);
  m.rows('noor-vermeer')[0].focus();
  m.press(m.rows('noor-vermeer')[0], 'Enter');
  assert.equal(m.rows('{people.noor-vermeer.title}').length, 1);
});

test('arrow keys move between the field rows and the drill-in rows', async () => {
  const m = await open();
  const items = [...m.pop.querySelectorAll('[role=menuitem]')];
  const peopleAt = items.findIndex((r) => r.textContent.trim().startsWith('people'));
  assert.ok(peopleAt > 0, 'field rows come before the Data sets rows');
  const last = items[peopleAt - 1];
  const lastText = last.textContent.replace(/\s+/g, ' ').trim();
  last.focus();
  m.press(last, 'ArrowDown');
  assert.match(m.focused(), /^people/);
  m.press(document.activeElement, 'ArrowDown');
  assert.match(m.focused(), /^places/);
  m.press(document.activeElement, 'ArrowUp');
  assert.match(m.focused(), /^people/);
  m.press(document.activeElement, 'ArrowUp');
  assert.equal(m.focused(), lastText);

  // inside a set: the count row, then the item rows
  m.click(m.rows('people')[0]);
  m.rows('{people.@count}')[0].focus();
  m.press(document.activeElement, 'ArrowDown');
  assert.match(m.focused(), /^Noor Vermeer/);
  m.press(document.activeElement, 'ArrowUp');
  assert.match(m.focused(), /^\{people\.@count\}/);
});

test('#121: the Property button\'s tooltip ends with "or type {name}", and the toolbar mounts without a global name', async () => {
  assert.equal(Object.hasOwn(globalThis, 'name'), false, 'no test helper sets a global name');
  const t = await mountToolbar({ path: '/photography/people/noor-vermeer/', id: 'wdg-uzz2', rich: {} });
  const tip = t.q('.widget-toolbar__property').getAttribute('title');
  assert.ok(tip.endsWith('or type {name}'), 'tooltip reads: ' + tip);
});
