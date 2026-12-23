import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load } from '../helpers/dom.mjs';

let Field;
let mount;
let unmount;
let flushSync;

before(async () => {
  globalThis.matchMedia = () => ({ matches: true });
  ({ Component: Field, mount, unmount, flushSync } = await load('fields/Field.svelte'));
});
after(cleanup);

function render(props) {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Field, { target, props });
  flushSync();
  return { target, done: () => (unmount(app), target.remove()) };
}

function button(target, label) {
  const found = target.querySelector(`button[aria-label="${label}"]`);
  assert.ok(found, label);
  return found;
}

test('number stepper steps the value through Field', () => {
  const values = [];
  const { target, done } = render({
    edit: 'size',
    label: 'Size',
    type: 'number',
    value: 4,
    step: 2,
    onvalue: (v) => values.push(v),
  });
  button(target, 'Increase Size').click();
  button(target, 'Decrease Size').click();
  assert.deepEqual(values, [6, 2]);
  done();
});

test('number stepper stops at its limits', () => {
  const values = [];
  const { target, done } = render({
    edit: 'size',
    label: 'Size',
    type: 'number',
    value: 10,
    min: 0,
    max: 10,
    onvalue: (v) => values.push(v),
  });
  assert.equal(button(target, 'Increase Size').disabled, true);
  assert.equal(button(target, 'Decrease Size').disabled, false);
  button(target, 'Decrease Size').click();
  assert.deepEqual(values, [9]);
  done();
});

test('empty image field offers choosing an image and no remove', () => {
  const { target, done } = render({ edit: 'photo', label: 'Photo', type: 'image', value: '', onvalue: () => {} });
  assert.ok(button(target, 'Choose Photo'));
  assert.ok(button(target, 'Choose Photo in Media'));
  assert.equal(target.querySelector('button[aria-label="Remove Photo"]'), null);
  assert.match(target.textContent, /No image/);
  done();
});

test('image field clears its image and opens media on change', () => {
  const values = [];
  let focused = 0;
  const { target, done } = render({
    edit: 'photo',
    label: 'Photo',
    type: 'image',
    value: 'cat.jpg',
    onvalue: (v) => values.push(v),
    onfocus: () => focused++,
  });
  assert.ok(target.querySelector('img'));
  button(target, 'Remove Photo').click();
  assert.deepEqual(values, ['']);
  button(target, 'Change Photo in Media').click();
  assert.equal(focused, 1);
  done();
});
