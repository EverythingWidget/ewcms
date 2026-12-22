import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load } from '../helpers/dom.mjs';

let Field;
let mount;
let flushSync;
before(async () => ({ Component: Field, mount, flushSync } = await load('fields/Field.svelte')));
after(cleanup);

test('a text field with help and an error: label, control, help and error come in that order, and the label names the control', () => {
  const target = document.createElement('div');
  document.body.append(target);
  mount(Field, {
    target,
    props: { label: 'Title', value: 'About', hint: 'Shown in search results', error: 'Too long' },
  });
  flushSync();
  const tf = target.querySelector('.field');
  const input = tf.querySelector('input');
  const label = tf.querySelector('.field__label');
  assert.equal(tf.tagName, 'LABEL', 'the field is a label');
  assert.equal(tf.getAttribute('for'), input.id, 'so a click on it reaches the input');
  assert.match(label.textContent, /Title/);
  const order = [label, input, tf.querySelector('.field__hint'), tf.querySelector('.error-message')];
  const all = [...tf.querySelectorAll('*')];
  for (let i = 1; i < order.length; i++)
    assert.ok(
      all.indexOf(order[i - 1]) < all.indexOf(order[i]),
      'read in order: label, control, help, error',
    );
  assert.match(tf.querySelector('.field__hint').textContent, /Shown in search results/);
  assert.match(tf.querySelector('.error-message').textContent, /Too long/);
});
