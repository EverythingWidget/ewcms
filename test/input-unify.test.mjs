// #46: one text input with the field look, Input.svelte (class .field__input). No component writes
// its own <input class="field__input"> / <textarea class="field__input"> / contenteditable with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { svelteNames } from './helpers/svelte-files.mjs';

const DIR = 'src/editor/svelte/';
const read = (f) => readFileSync(f, 'utf8');
const markup = (s) => s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
const files = svelteNames().filter((f) => f.endsWith('.svelte'));

test('only Input.svelte makes a .field__input element', () => {
  for (const f of files) {
    if (f === 'controls/Input.svelte') continue;
    const m = markup(read(DIR + f));
    for (const t of m.matchAll(/<(input|textarea|div)\b([^>]*?)\/?>/gs)) {
      assert.doesNotMatch(t[2], /\btf__input\b/, `${f}: a hand-written <${t[1]}> with tf__input`);
    }
  }
  const input = markup(read(DIR + 'controls/Input.svelte'));
  assert.match(input, /<input bind:this=\{element\} bind:value/);
  assert.match(input, /<textarea bind:this=\{element\} bind:value/);
});

test('every component that imports Input renders it, and every contenteditable box is an Input', async () => {
  const users = files.filter((f) => /import Input from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Input\.svelte';/.test(read(DIR + f)));
  assert.ok(users.length >= 10, `only ${users.length} components import Input: the pattern broke`);
  for (const f of users) assert.match(markup(read(DIR + f)), /<Input\b/, f);
  // the segments box (chips in a contenteditable) is the one contenteditable field
  const { parseHTML } = await import('linkedom');
  const { renderSegments } = await import('../src/editor/svelte/fields/segments-input.js');
  const { document } = parseHTML('<div id="x"></div>');
  const el = document.getElementById('x');
  renderSegments(el, [{ property: 'role' }, { t: ' here' }], new Set(['role']));
  assert.equal(el.querySelector('[data-property="role"]').textContent, '{role}');
  assert.match(el.textContent, / here$/);
  for (const f of files) {
    if (f === 'controls/Input.svelte') continue;
    assert.doesNotMatch(markup(read(DIR + f)), /<(div|span)\b[^>]*contenteditable[^>]*field__input/, f);
  }
});
