// #46: a field is a flex column with one gap (--gap-label) between its label, control, help and
// error; the help has no smaller gap of its own; one .field__label for the label row and the
// labels inside an image or source card; a Hint has no margin of its own; --gap-fields and
// --gap-label are aliases of --space-* tokens.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load } from './helpers/dom.mjs';

let Field;
let mount;
let flushSync;
before(async () => ({ Component: Field, mount, flushSync } = await load('fields/Field.svelte')));
after(cleanup);

test('a text field with help and an error: label, control, help and error are the field’s children, in that order', () => {
  const target = document.createElement('div');
  document.body.append(target);
  mount(Field, {
    target,
    props: { label: 'Title', value: 'About', help: 'Shown in search results', error: 'Too long' },
  });
  flushSync();
  const tf = target.querySelector('.field');
  const kids = [...tf.children].map((c) => c.className.split(' ')[0]);
  assert.deepEqual(kids, ['field__label', 'field__ctrl', 'field__help', 'error-row']);
  assert.equal(tf.querySelector('.field__ctrl input').classList.contains('field__input'), true);
  assert.match(tf.querySelector('.field__help').textContent, /Shown in search results/);
  assert.match(tf.querySelector('.error-row').textContent, /Too long/);
});
