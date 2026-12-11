// #46: a field is a flex column with one gap (--gap-label) between its label, control, help and
// error; the help has no smaller gap of its own; one .field__label for the label row and the
// labels inside an image or source card; a Hint has no margin of its own; --gap-fields and
// --gap-label are aliases of --space-* tokens.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { cleanup, document, load } from './helpers/dom.mjs';
import { svelteNames } from './helpers/svelte-files.mjs';

const DIR = 'src/editor/svelte/';
const read = (f) => readFileSync(f, 'utf8');
const editor = read('src/editor/styles/editor.scss');
const tokens = read('src/editor/styles/_tokens.scss');
const rule = (css, sel) => {
  const i = css.indexOf(sel + ' {');
  return i < 0 ? '' : css.slice(i, css.indexOf('}', i));
};

test('the field is a flex column with the one label gap; label and help have no margins', () => {
  const tf = rule(editor, '.field');
  assert.match(tf, /display: flex;/);
  assert.match(tf, /flex-direction: column;/);
  assert.match(tf, /gap: var\(--gap-label\);/);
  assert.doesNotMatch(rule(editor, '.field > .field__label'), /margin/);
  assert.doesNotMatch(rule(editor, '.field__help'), /margin/);
  // the error row's own top padding is cancelled inside a field, so the gap is the only space
  assert.match(rule(editor, '.field > :global(.error-row)'), /padding-top: 0;/);
});

test('gap tokens: --gap-fields and --gap-label are aliases of --space-* tokens, on the 4px grid', () => {
  assert.match(tokens, /--gap-fields: var\(--space-4\);/);
  assert.match(tokens, /--gap-label: var\(--space-2\);/);
  for (const m of tokens.matchAll(/--space-\d: (\d+)px;/g)) assert.equal(Number(m[1]) % 4, 0);
});

test('one label class: .field__label; no .tf__label, .sc__label or .image__label left', () => {
  const all = [
    ...svelteNames().filter((f) => f.endsWith('.svelte')).map((f) => DIR + f),
    'src/editor/styles/editor.scss',
  ];
  for (const f of all) {
    assert.doesNotMatch(read(f), /(?<![\w-])(tf|sc|image)__label(?![\w-])/, f);
  }
  assert.match(read(DIR + 'sources/SourceField.svelte'), /class="field__label source-field__label"/);
  assert.match(read(DIR + 'fields/Field.svelte'), /class="field__label"/);
});

test('a Hint has no margin of its own', () => {
  const hint = read(DIR + 'controls/Hint.svelte');
  const css = hint.slice(hint.indexOf('<style'));
  for (const m of css.matchAll(/margin[^:]*:\s*([^;]+);/g)) assert.equal(m[1].trim(), '0');
});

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
