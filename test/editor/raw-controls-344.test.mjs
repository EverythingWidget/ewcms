import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load } from '../helpers/dom.mjs';

let ColorSlot;
let mount;
let unmount;
let flushSync;

before(async () => {
  ({ Component: ColorSlot, mount, unmount, flushSync } = await load('fields/ColorSlot.svelte'));
});
after(cleanup);

function mountSlot(props) {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(ColorSlot, { target, props: { name: 'Accent', hex: '#ff0000', onpick: () => {}, ...props } });
  flushSync();
  return { target, done: () => (unmount(app), target.remove()) };
}

test('colour slot reset arrow runs the reset when clicked', () => {
  let resets = 0;
  const { target, done } = mountSlot({
    reset: { on: true, label: 'Reset Accent', title: 'Back to the site color', run: () => resets++ },
  });
  const arrow = target.querySelector('[aria-label="Reset Accent"]');
  assert.ok(arrow);
  arrow.click();
  flushSync();
  assert.equal(resets, 1);
  done();
});

test('colour slot offers no reset when there is nothing to reset', () => {
  let resets = 0;
  const { target, done } = mountSlot({ reset: { on: false, label: 'Reset Accent', run: () => resets++ } });
  const arrow = target.querySelector('[aria-label="Reset Accent"]');
  arrow?.click();
  flushSync();
  assert.equal(resets, 0);
  done();
});
