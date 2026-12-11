// ListItemRow (the one click-to-open row): Alt+↑/↓ on its grip reorders, an arrow key moves focus
// to the next row's matching control, and its buttons are siblings, never a button in a button.
// The component is compiled and mounted for real (linkedom).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, window } from './helpers/dom.mjs';

let mount;
let flushSync;
let Row;

// after a move the row looks its list up again from the event, a tick later, when the event's
// currentTarget is the document (as in a browser, once Svelte's own handling is done)

before(async () => {
  window.document.closest = () => null;
  Object.defineProperty(window.Event.prototype, 'currentTarget', { configurable: true, get: () => window.document, set() {} });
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
    Object.defineProperty(ev, 'currentTarget', { configurable: true, writable: true, value: null });
    el.dispatchEvent(ev);
    return ev;
  };
  return { rows, moves, press };
}

test('Alt+↓ on a row’s grip moves it down one; Alt+↑ on the first row does nothing', () => {
  const { rows, moves, press } = setup({ grip: true });
  const ev = press(rows[0].querySelector('.list-item-row__grip'), 'ArrowDown', { altKey: true });
  assert.deepEqual(moves, [[0, 1]]);
  assert.equal(ev.defaultPrevented, true);
  press(rows[0].querySelector('.list-item-row__grip'), 'ArrowUp', { altKey: true });
  assert.deepEqual(moves, [[0, 1]], 'no row above the first');
});

test('Alt+↓ nudges only from the grip: not from the row’s main button, not on a row without a grip', () => {
  const withGrip = setup({ grip: true });
  withGrip.press(withGrip.rows[0].querySelector('.list-item-row__main'), 'ArrowDown', { altKey: true });
  assert.deepEqual(withGrip.moves, []);
  const noGrip = setup({ grip: false });
  noGrip.press(noGrip.rows[0].querySelector('.list-item-row__main'), 'ArrowDown', { altKey: true });
  assert.deepEqual(noGrip.moves, []);
});

test('↓ moves focus to the next row’s main button', () => {
  const { rows, press } = setup({});
  press(rows[0].querySelector('.list-item-row__main'), 'ArrowDown');
  assert.equal(document.activeElement, rows[1].querySelector('.list-item-row__main'));
});

test('grip, main button and the edit / remove buttons are siblings in the row, the › comes last', () => {
  const { rows } = setup({ grip: true, onedit: () => {}, onremove: () => {} });
  const row = rows[0];
  assert.equal(row.querySelectorAll('button button').length, 0, 'no button inside a button');
  const kids = [...row.children].map((c) => c.className.split(' ')[0]);
  assert.deepEqual(kids, ['list-item-row__grip', 'list-item-row__main', 'list-item-row__actions']);
  assert.equal(row.querySelectorAll('.list-item-row__actions button').length, 2);
  const go = setup({ go: true }).rows[0];
  assert.ok(go.querySelector('.list-item-row__actions .list-item-row__go'), 'the › shows when there is nothing else');
});
