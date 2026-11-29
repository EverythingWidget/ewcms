// Switch: the one on/off switch. Behaviour: always a checkbox with role="switch", its name from
// `label` or `labelledby`, onchange(bool) on a click, disabled and onfocus. The component is
// compiled and mounted for real (linkedom).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, window } from './helpers/dom.mjs';

let mount;
let unmount;
let flushSync;
let Switch;

before(async () => {
  ({ Component: Switch, mount, unmount, flushSync } = await load('Switch.svelte'));
});

after(cleanup);

function setup(props) {
  const target = document.createElement('div');
  document.body.append(target);
  const calls = [];
  const app = mount(Switch, {
    target,
    props: { ...props, onchange: (v) => calls.push(v), onfocus: () => calls.push('focus') },
  });
  flushSync();
  const input = target.firstElementChild;
  // a click flips the checkbox, then fires change with the new state
  const click = () => {
    input.checked = !input.checked;
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  return { input, click, calls, done: () => (unmount(app), target.remove()) };
}

test('a checkbox with role="switch" and the switch class, off by default', () => {
  const s = setup({ label: 'Show it' });
  assert.equal(s.input.tagName, 'INPUT');
  assert.equal(s.input.getAttribute('type'), 'checkbox');
  assert.equal(s.input.getAttribute('role'), 'switch');
  assert.match(s.input.getAttribute('class'), /\bswitch\b/);
  assert.equal(s.input.checked, false);
  s.done();
});

test('checked sets its state; class adds a place for it', () => {
  const s = setup({ label: 'Show it', checked: true, class: 'here' });
  assert.equal(s.input.checked, true);
  assert.match(s.input.getAttribute('class'), /\bswitch\b.*\bhere\b|\bhere\b.*\bswitch\b/);
  s.done();
});

test('its name: label is the aria-label, labelledby the id of another element, title its tooltip', () => {
  const a = setup({ label: 'Own page', title: 'This page' });
  assert.equal(a.input.getAttribute('aria-label'), 'Own page');
  assert.equal(a.input.getAttribute('title'), 'This page');
  assert.equal(a.input.getAttribute('aria-labelledby'), null);
  a.done();
  const b = setup({ labelledby: 'x-scale' });
  assert.equal(b.input.getAttribute('aria-labelledby'), 'x-scale');
  assert.equal(b.input.getAttribute('aria-label'), null);
  b.done();
});

test('a click calls onchange with the new state as a boolean, on and off', () => {
  const s = setup({ label: 'Show it', checked: false });
  s.click();
  s.click();
  assert.deepEqual(s.calls, [true, false]);
  s.done();
});

test('disabled is on the input; onfocus is called when it takes focus', () => {
  const s = setup({ label: 'Show it', disabled: true });
  assert.equal(s.input.hasAttribute('disabled'), true);
  s.input.dispatchEvent(new window.Event('focus'));
  assert.deepEqual(s.calls, ['focus']);
  s.done();
  const on = setup({ label: 'Show it' });
  assert.equal(on.input.hasAttribute('disabled'), false);
  on.done();
});
