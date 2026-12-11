// ListItemRow (the one click-to-open row): Alt+↑/↓ on its grip reorders, an arrow key moves focus
// to the next row's matching control, and its buttons are siblings, never a button in a button.
// The component is compiled and mounted for real (linkedom).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, window } from './helpers/dom.mjs';

let mount;
let flushSync;
let Row;

before(async () => {
  ({ Component: Row, mount, flushSync } = await load('ListItemRow.svelte'));
});
after(cleanup);

/** Two rows in a list; `props` apply to both. */
function setup(props) {
  const list = document.createElement('ul');
  document.body.append(list);
  const moves = [];
  [0, 1].forEach((i) => {
    const li = document.createElement('li');
    list.append(li);
    mount(Row, { target: li, props: { name: `Row ${i}`, index: i, length: 2, onmove: (a, b) => moves.push([a, b]), ...props } });
  });
  flushSync();
  const rows = [...list.querySelectorAll('.list-item-row')];
  // linkedom has no KeyboardEvent
  const press = (el, key, extra = {}) => {
    const ev = Object.assign(new window.Event('keydown', { bubbles: true, cancelable: true }), { key, ...extra });
    el.dispatchEvent(ev);
    return ev;
  };
  return { rows, moves, press };
}

/** A row's grip: the button labelled "Move: <name> …". */
const gripOf = (row) => [...row.querySelectorAll('button')].find((b) => b.getAttribute('aria-label')?.startsWith('Move:'));
/** A row's main button: the one named by the row's name, not by a Move / Edit / Remove label. */
const mainOf = (row, i) =>
  [...row.querySelectorAll('button')].find((b) => !b.hasAttribute('aria-label') && b.textContent.includes(`Row ${i}`));

test('Alt+↓ on a row’s grip moves it down one; Alt+↑ on the first row does nothing', () => {
  const { rows, moves, press } = setup({ grip: true });
  const ev = press(gripOf(rows[0]), 'ArrowDown', { altKey: true });
  assert.deepEqual(moves, [[0, 1]]);
  assert.equal(ev.defaultPrevented, true);
  press(gripOf(rows[0]), 'ArrowUp', { altKey: true });
  assert.deepEqual(moves, [[0, 1]], 'no row above the first');
});

test('after Alt+↓ on a grip, focus follows it to the moved row’s grip', async () => {
  const { rows, moves, press } = setup({ grip: true });
  const grip = gripOf(rows[0]);
  grip.focus();
  press(grip, 'ArrowDown', { altKey: true });
  await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(moves, [[0, 1]]);
  assert.equal(document.activeElement, gripOf(rows[1]));
});

test('Alt+↓ nudges only from the grip: not from the row’s main button, not on a row without a grip', () => {
  const withGrip = setup({ grip: true });
  withGrip.press(mainOf(withGrip.rows[0], 0), 'ArrowDown', { altKey: true });
  assert.deepEqual(withGrip.moves, []);
  const noGrip = setup({ grip: false });
  noGrip.press(mainOf(noGrip.rows[0], 0), 'ArrowDown', { altKey: true });
  assert.deepEqual(noGrip.moves, []);
});

test('↓ moves focus to the next row’s main button', () => {
  const { rows, press } = setup({});
  press(mainOf(rows[0], 0), 'ArrowDown');
  assert.equal(document.activeElement, mainOf(rows[1], 1));
});

test('grip, main button and the edit / remove buttons are siblings in the row, the › comes last', () => {
  const { rows } = setup({ grip: true, onedit: () => {}, onremove: () => {} });
  const row = rows[0];
  assert.equal(row.querySelectorAll('button button').length, 0, 'no button inside a button');
  const buttons = [...row.querySelectorAll('button')];
  assert.equal(buttons.length, 4);
  assert.equal(buttons[0], gripOf(row), 'the grip comes first');
  assert.equal(buttons[1], mainOf(row, 0), 'then the main button');
  assert.match(buttons[2].getAttribute('aria-label'), /^Edit/);
  assert.match(buttons[3].getAttribute('aria-label'), /^Remove/);
  const go = setup({ go: true }).rows[0];
  assert.equal(go.querySelectorAll('button').length, 1, 'the › is no button: only the main button');
  assert.ok(go.querySelector('.list-item-row__go'), 'the › shows when there is nothing else');
});
