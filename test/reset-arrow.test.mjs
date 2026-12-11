// ResetArrow: the one reset button. Its slot is always there, so turning a reset on or off never
// shifts its row: off it is hidden from the keyboard and screen readers, on it is a button that
// reverts.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, window } from './helpers/dom.mjs';

let mount;
let flushSync;
let ResetArrow;

before(async () => {
  ({ Component: ResetArrow, mount, flushSync } = await load('ResetArrow.svelte'));
});
after(cleanup);

function setup(props) {
  const target = document.createElement('div');
  document.body.append(target);
  const clicks = [];
  mount(ResetArrow, { target, props: { label: 'Reset size', onclick: () => clicks.push('reset'), ...props } });
  flushSync();
  return { button: target.querySelector('button'), clicks };
}

test('on: a focusable button that reverts when clicked', () => {
  const { button, clicks } = setup({ shown: true });
  assert.equal(button.getAttribute('tabindex'), '0');
  assert.equal(button.getAttribute('aria-hidden'), null);
  assert.equal(button.getAttribute('aria-label'), 'Reset size');
  button.dispatchEvent(new window.Event('click', { bubbles: true }));
  assert.deepEqual(clicks, ['reset']);
});

test('off: still in the row, but out of the tab order and hidden from screen readers', () => {
  const { button } = setup({ shown: false });
  assert.ok(button, 'the slot stays in the row');
  assert.equal(button.getAttribute('tabindex'), '-1');
  assert.equal(button.getAttribute('aria-hidden'), 'true');
});
