// A field's label row is exactly --size-label (24px), never taller. Buttons in it take that
// height from context (--btn-height, set by .field__label), with no size or small prop.
// The (i) stays 16px, the unsaved dot 6px, a Switch in the label 20px.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('label row is exactly --size-label and sets the button-height context', () => {
  const tokens = read('src/editor/styles/_tokens.scss');
  assert.match(tokens, /--size-label:\s*24px;/);
  const editor = read('src/editor/styles/editor.scss');
  const at = editor.search(/^\.field > \.field__label \{/m);
  const label = editor.slice(at);
  const block = label.slice(0, label.indexOf('\n}'));
  assert.match(block, /height:\s*var\(--size-label\);/);
  assert.doesNotMatch(block, /min-height:\s*24px;/);
  assert.match(block, /--btn-height:\s*var\(--size-label\);/);
});

test('Button reads --btn-height for its height and icon-only width; no size prop', () => {
  const btn = read('src/editor/svelte/controls/Button.svelte');
  assert.match(btn, /\.button \{[\s\S]*?height:\s*var\(--btn-height, var\(--size-control\)\);/);
  assert.match(btn, /\.button--solo \{[^}]*width:\s*var\(--btn-height, var\(--size-control\)\);/);
  assert.match(btn, /\.button--ghost\.button--solo \{[^}]*width:\s*var\(--btn-height, var\(--size-control\)\);/);
  // link: 24px box in a label, inline text line elsewhere; text stays 16px
  const link = btn.slice(btn.indexOf('.button--link {'));
  assert.match(link, /height:\s*var\(--btn-height, auto\);/);
  assert.doesNotMatch(btn, /\bsize\s*=/);
  assert.doesNotMatch(btn, /\bsmall\b/);
});

test('label-row reset is a 24×24 ghost; its slot is reserved; card-bar reset stays 16px', () => {
  const field = read('src/editor/svelte/fields/Field.svelte');
  const arrow = read('src/editor/svelte/controls/ResetArrow.svelte');
  const editor = read('src/editor/styles/editor.scss');
  assert.match(field, /<ResetArrow/);
  assert.match(arrow, /width:\s*var\(--reset-size, 16px\);/);
  assert.match(arrow, /height:\s*var\(--reset-size, 16px\);/);
  assert.match(arrow, /border-radius:\s*var\(--reset-radius, 0\);/);
  assert.match(arrow, /&\.is-on:hover \{[^}]*background:\s*var\(--reset-hover-bg, none\);/);
  // reserved when the slot is used, hidden when off
  assert.match(field, /\{#if reset\}/);
  assert.doesNotMatch(field, /\{#if reset\?\.on\}/);

  const at = editor.search(/^\.field > \.field__label \{/m);
  const block = editor.slice(at, editor.indexOf('\n}', at));
  assert.match(block, /--reset-size:\s*var\(--size-label\);/);
  assert.match(block, /--reset-radius:\s*var\(--radius-md\);/);
  assert.match(block, /--reset-hover-bg:\s*var\(--field-hover\);/);

  const color = read('src/editor/svelte/fields/ColorElement.svelte');
  assert.match(color, /<ResetArrow/);
  // fill slot reserved, sized by the same context variable (16px outside a label)
  assert.match(color, /<span class="color-element__role-end">/);
  assert.match(color, /\.color-element__role-end \{[^}]*width:\s*var\(--reset-size, 16px\);/);
});

test('opacity stepper and compact Select in a label are --size-label; (i), dot, Switch unchanged', () => {
  const color = read('src/editor/svelte/fields/ColorElement.svelte');
  assert.match(color, /\.color-element__opacity \{[^}]*height:\s*var\(--size-label\);/);
  assert.match(color, /\.color-element__opacity-step \{[^}]*width:\s*var\(--size-label\);/);

  const sel = read('src/editor/svelte/controls/Select.svelte');
  assert.match(sel, /&\.is-compact \{[\s\S]*?height:\s*var\(--size-label\);/);

  const info = read('src/editor/svelte/controls/InfoHelp.svelte');
  assert.match(info, /width:\s*16px;\s*height:\s*16px;/);

  const sw = read('src/editor/svelte/controls/Switch.svelte');
  assert.match(sw, /height:\s*20px;/);

  const tokens = read('src/editor/styles/_tokens.scss');
  assert.match(tokens, /--size-unsaved:\s*6px;/);
});
