// A field's label row is exactly --size-label (24px), never taller. Buttons in it take that
// height from context (--btn-height, set by .tf__label), with no size or small prop.
// The (i) stays 16px, the unsaved dot 6px, a Switch in the label 20px.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('label row is exactly --size-label and sets the button-height context', () => {
  const tokens = read('src/editor/styles/_tokens.scss');
  assert.match(tokens, /--size-label:\s*24px;/);
  const editor = read('src/editor/styles/editor.scss');
  const at = editor.search(/^\.tf__label \{/m);
  const label = editor.slice(at);
  const block = label.slice(0, label.indexOf('\n}'));
  assert.match(block, /height:\s*var\(--size-label\);/);
  assert.doesNotMatch(block, /min-height:\s*24px;/);
  assert.match(block, /--btn-height:\s*var\(--size-label\);/);
});

test('Button reads --btn-height for its height and icon-only width; no size prop', () => {
  const btn = read('src/editor/svelte/Button.svelte');
  assert.match(btn, /\.btn \{[\s\S]*?height:\s*var\(--btn-height, var\(--size-control\)\);/);
  assert.match(btn, /\.btn--solo \{[^}]*width:\s*var\(--btn-height, var\(--size-control\)\);/);
  assert.match(btn, /\.btn--ghost\.btn--solo \{[^}]*width:\s*var\(--btn-height, var\(--size-control\)\);/);
  // link: 24px box in a label, inline text line elsewhere; text stays 16px
  const link = btn.slice(btn.indexOf('.btn--link {'));
  assert.match(link, /height:\s*var\(--btn-height, auto\);/);
  assert.match(link, /line-height:\s*16px;/);
  assert.doesNotMatch(btn, /\bsize\s*=/);
  assert.doesNotMatch(btn, /\bsmall\b/);
});

test('label-row reset is a 24×24 ghost; its slot is reserved; card-bar reset stays 16px', () => {
  const field = read('src/editor/svelte/Field.svelte');
  assert.match(field, /\.tf__reset \{[^}]*width:\s*var\(--size-label\);/);
  assert.match(field, /\.tf__reset \{[^}]*height:\s*var\(--size-label\);/);
  assert.match(field, /\.tf__reset \{[^}]*border-radius:\s*var\(--radius-md\);/);
  assert.match(field, /&\.is-on:hover \{[^}]*background:\s*var\(--field-hover\);/);
  // reserved when the slot is used, hidden when off
  assert.match(field, /\{#if reset\}/);
  assert.doesNotMatch(field, /\{#if reset\?\.on\}/);

  const color = read('src/editor/svelte/ColorElement.svelte');
  assert.match(color, /:global\(\.tf__label\) \.crole__reset,[\s\S]*?width:\s*var\(--size-label\);/);
  assert.match(color, /:global\(\.tf__label\) \.crole__reset \{[\s\S]*?background:\s*var\(--field-hover\);/);
  // fill slot reserved
  assert.match(color, /<span class="crole__end">/);
  // theme card bar reset is not a label row
  assert.match(color, /\.crole__reset \{[^}]*width:\s*16px;/);
});

test('opacity stepper and compact Select in a label are --size-label; (i), dot, Switch unchanged', () => {
  const color = read('src/editor/svelte/ColorElement.svelte');
  assert.match(color, /\.copa \{[^}]*height:\s*var\(--size-label\);/);
  assert.match(color, /\.copa__step \{[^}]*width:\s*var\(--size-label\);/);

  const sel = read('src/editor/svelte/Select.svelte');
  assert.match(sel, /&\.is-compact \{[\s\S]*?height:\s*var\(--size-label\);/);

  const info = read('src/editor/svelte/InfoHelp.svelte');
  assert.match(info, /width:\s*16px;\s*height:\s*16px;/);

  const sw = read('src/editor/svelte/Switch.svelte');
  assert.match(sw, /height:\s*20px;/);

  const tokens = read('src/editor/styles/_tokens.scss');
  assert.match(tokens, /--size-unsaved:\s*6px;/);
});
