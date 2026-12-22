import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, window } from '../helpers/dom.mjs';

let mount;
let flushSync;
let ListItem;

before(async () => {
  ({ Component: ListItem, mount, flushSync } = await load('ListItem.svelte'));
});
after(cleanup);

function setup(props) {
  const list = document.createElement('ul');
  document.body.append(list);
  const moves = [];
  [0, 1].forEach((i) => {
    const li = document.createElement('li');
    list.append(li);
    mount(ListItem, { target: li, props: { name: `List item ${i}`, index: i, length: 2, onmove: (a, b) => moves.push([a, b]), ...props } });
  });
  flushSync();
  const listItems = [...list.querySelectorAll('.list-item')];
  // linkedom has no KeyboardEvent
  const press = (el, key, extra = {}) => {
    const ev = Object.assign(new window.Event('keydown', { bubbles: true, cancelable: true }), { key, ...extra });
    el.dispatchEvent(ev);
    return ev;
  };
  return { listItems, moves, press };
}

const gripOf = (listItem) => [...listItem.querySelectorAll('button')].find((b) => b.getAttribute('aria-label')?.startsWith('Move:'));
const mainOf = (listItem, i) =>
  [...listItem.querySelectorAll('button')].find((b) => !b.hasAttribute('aria-label') && b.textContent.includes(`List item ${i}`));

test('Alt+↓ on a list item’s grip moves it down one; Alt+↑ on the first list item does nothing', () => {
  const { listItems, moves, press } = setup({ grip: true });
  const ev = press(gripOf(listItems[0]), 'ArrowDown', { altKey: true });
  assert.deepEqual(moves, [[0, 1]]);
  assert.equal(ev.defaultPrevented, true);
  press(gripOf(listItems[0]), 'ArrowUp', { altKey: true });
  assert.deepEqual(moves, [[0, 1]], 'no list item above the first');
});

test('after Alt+↓ on a grip, focus follows it to the moved list item’s grip', async () => {
  const { listItems, moves, press } = setup({ grip: true });
  const grip = gripOf(listItems[0]);
  grip.focus();
  press(grip, 'ArrowDown', { altKey: true });
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(moves, [[0, 1]]);
  assert.equal(document.activeElement, gripOf(listItems[1]));
});

test('Alt+↓ nudges only from the grip: not from the list item’s main button, not on a list item without a grip', () => {
  const withGrip = setup({ grip: true });
  withGrip.press(mainOf(withGrip.listItems[0], 0), 'ArrowDown', { altKey: true });
  assert.deepEqual(withGrip.moves, []);
  const noGrip = setup({ grip: false });
  noGrip.press(mainOf(noGrip.listItems[0], 0), 'ArrowDown', { altKey: true });
  assert.deepEqual(noGrip.moves, []);
});

test('↓ moves focus to the next list item’s main button', () => {
  const { listItems, press } = setup({});
  press(mainOf(listItems[0], 0), 'ArrowDown');
  assert.equal(document.activeElement, mainOf(listItems[1], 1));
});

test('grip, main button and the edit / remove buttons are siblings in the list item, the › comes last', () => {
  const { listItems } = setup({ grip: true, onedit: () => {}, onremove: () => {} });
  const listItem = listItems[0];
  assert.equal(listItem.querySelectorAll('button button').length, 0, 'no button inside a button');
  const buttons = [...listItem.querySelectorAll('button')];
  assert.equal(buttons.length, 4);
  assert.equal(buttons[0], gripOf(listItem), 'the grip comes first');
  assert.equal(buttons[1], mainOf(listItem, 0), 'then the main button');
  assert.match(buttons[2].getAttribute('aria-label'), /^Edit/);
  assert.match(buttons[3].getAttribute('aria-label'), /^Remove/);
  const go = setup({ go: true }).listItems[0];
  assert.equal(go.querySelectorAll('button').length, 1, 'the › is no button: only the main button');
  assert.ok(go.querySelector('.list-item__go'), 'the › shows when there is nothing else');
});
