import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, mountToolbar } from '../helpers/toolbar-mount.mjs';
import { document, window } from '../helpers/dom.mjs';

after(cleanup);

const open = async () => {
  const t = await mountToolbar({ path: '/photography/people/noor-vermeer/', id: 'wdg-uzz2', rich: {} });
  t.click(t.q('.widget-toolbar__property'));
  const pop = t.q('.widget-toolbar__pop');
  const menuItems = (text) => [...pop.querySelectorAll('[role=menuitem]')].filter((r) => r.textContent.includes(text));
  const press = (el, key) => {
    const e = new window.Event('keydown', { bubbles: true, cancelable: true });
    e.key = key;
    el.dispatchEvent(e);
    if (key === 'Enter' && !e.defaultPrevented && el.tagName === 'BUTTON') el.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
    t.flushSync();
  };
  const focused = () => document.activeElement?.textContent.replace(/\s+/g, ' ').trim() ?? '';
  return { ...t, pop, menuItems, press, focused };
};

test('clicking a Data sets menu item opens that set; clicking an item menu item opens its fields; the drill-in menu items are menu items', async () => {
  const m = await open();
  assert.equal(m.menuItems('people').length, 1, 'the Data sets menu item is a menu item');
  m.click(m.menuItems('people')[0]);
  assert.equal(m.menuItems('{people.@count}').length, 1);
  assert.equal(m.menuItems('noor-vermeer').length, 1, 'the item menu item is a menu item');
  m.click(m.menuItems('noor-vermeer')[0]);
  assert.equal(m.menuItems('{people.noor-vermeer.title}').length, 1);
});

test('Enter on a focused Data sets menu item opens that set; Enter on a focused item menu item opens its fields', async () => {
  const m = await open();
  m.menuItems('people')[0].focus();
  m.press(m.menuItems('people')[0], 'Enter');
  assert.equal(m.menuItems('{people.@count}').length, 1);
  m.menuItems('noor-vermeer')[0].focus();
  m.press(m.menuItems('noor-vermeer')[0], 'Enter');
  assert.equal(m.menuItems('{people.noor-vermeer.title}').length, 1);
});

test('arrow keys move between the field menu items and the drill-in menu items', async () => {
  const m = await open();
  const items = [...m.pop.querySelectorAll('[role=menuitem]')];
  const peopleAt = items.findIndex((r) => r.textContent.trim().startsWith('people'));
  assert.ok(peopleAt > 0, 'field menu items come before the Data sets menu items');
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

  m.click(m.menuItems('people')[0]);
  m.menuItems('{people.@count}')[0].focus();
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
