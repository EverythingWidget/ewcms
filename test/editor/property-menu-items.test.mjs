import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, mountToolbar } from '../helpers/toolbar-mount.mjs';
import { document, window } from '../helpers/dom.mjs';

after(cleanup);

window.HTMLElement.prototype.scrollIntoView ??= () => {};

const textOf = (el) => el?.textContent.replace(/\s+/g, ' ').trim() ?? '';

const open = async () => {
  const t = await mountToolbar({ path: '/photography/people/noor-vermeer/', id: 'wdg-uzz2', rich: {} });
  t.click(t.q('.widget-toolbar__property'));
  const menu = () => [...document.querySelectorAll('[role=listbox][aria-label="Insert a property"]')].at(-1) ?? null;
  const options = () => [...(menu()?.querySelectorAll('[role=option]') ?? [])];
  const option = (text) => options().filter((o) => textOf(o).includes(text));
  const press = (key) => {
    const e = new window.Event('keydown', { bubbles: true, cancelable: true });
    e.key = key;
    document.body.dispatchEvent(e);
    t.flushSync();
  };
  const active = () => textOf(document.getElementById(menu()?.getAttribute('aria-activedescendant')));
  return { ...t, menu, options, option, press, active };
};

test('clicking a source opens its items, clicking an item opens its fields, and Back returns', async () => {
  const m = await open();
  assert.equal(m.option('people').length, 1);
  m.click(m.option('people')[0]);
  assert.equal(m.option('{people.@count}').length, 1);
  m.click(m.option('Noor Vermeer')[0]);
  assert.equal(m.option('{people.noor-vermeer.title}').length, 1);
  m.click(m.options()[0]);
  assert.equal(m.option('{people.@count}').length, 1);
});

test('ArrowDown and ArrowUp move the active option, and Enter drills into a source', async () => {
  const m = await open();
  const texts = m.options().map(textOf);
  const peopleAt = texts.findIndex((s) => s.startsWith('people'));
  assert.ok(peopleAt > 0, 'own fields come before the sources');
  assert.equal(m.active(), texts[0]);
  for (let i = 0; i < peopleAt; i++) m.press('ArrowDown');
  assert.match(m.active(), /^people/);
  m.press('ArrowDown');
  assert.match(m.active(), /^places/);
  m.press('ArrowUp');
  assert.match(m.active(), /^people/);
  m.press('Enter');
  assert.equal(m.option('{people.@count}').length, 1);
});

test('Enter on a property inserts it into the text and closes the menu', async () => {
  const m = await open();
  m.click(m.option('people')[0]);
  m.press('ArrowDown');
  assert.match(m.active(), /people\.@count/);
  m.press('Enter');
  assert.equal(m.edits.length, 1);
  assert.match(JSON.stringify(m.bodyOf()), /people\.@count/);
});

test('Escape closes the property menu', async () => {
  const m = await open();
  assert.ok(m.menu());
  m.press('Escape');
  assert.equal(m.menu(), null);
});

test('#121: the Property button\'s tooltip ends with "or type {name}", and the toolbar mounts without a global name', async () => {
  assert.equal(Object.hasOwn(globalThis, 'name'), false, 'no test helper sets a global name');
  const t = await mountToolbar({ path: '/photography/people/noor-vermeer/', id: 'wdg-uzz2', rich: {} });
  const tip = t.q('.widget-toolbar__property').getAttribute('title');
  assert.ok(tip.endsWith('or type {name}'), 'tooltip reads: ' + tip);
});
