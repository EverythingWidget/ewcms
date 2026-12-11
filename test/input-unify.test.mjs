// #46: one text input with the field look, Input.svelte (class .field__input). No component writes
// its own <input class="field__input"> / <textarea class="field__input"> / contenteditable with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const DIR = 'src/editor/svelte/';
const read = (f) => readFileSync(f, 'utf8');
const markup = (s) => s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
const files = readdirSync(DIR).filter((f) => f.endsWith('.svelte'));

test('only Input.svelte makes a .field__input element', () => {
  for (const f of files) {
    if (f === 'Input.svelte') continue;
    const m = markup(read(DIR + f));
    for (const t of m.matchAll(/<(input|textarea|div)\b([^>]*?)\/?>/gs)) {
      assert.doesNotMatch(t[2], /\btf__input\b/, `${f}: a hand-written <${t[1]}> with tf__input`);
    }
  }
  const input = markup(read(DIR + 'Input.svelte'));
  assert.match(input, /<input bind:this=\{element\} bind:value/);
  assert.match(input, /<textarea bind:this=\{element\} bind:value/);
});

test('Field and the bare inputs use Input', () => {
  for (const f of [
    'Field.svelte',
    'AddPageDialog.svelte',
    'FirstRunDialog.svelte',
    'MakeSyncedDialog.svelte',
    'PublishDialog.svelte',
    'SourcesDialog.svelte',
    'ItemDialog.svelte',
    'PreviewDialog.svelte',
    'ColorPicker.svelte',
    'MediaDialog.svelte',
    'WidgetLayout.svelte',
    'Slider.svelte',
    'SlugField.svelte',
    'ElementsInput.svelte',
  ]) {
    const s = read(DIR + f);
    assert.match(s, /import Input from '\.\/Input\.svelte';/, f);
    assert.match(markup(s), /<Input\b/, f);
  }
});
