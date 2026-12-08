// A field's revert control (Field.svelte): when the reset slot is used, its 24px (--size-label) is always
// reserved at the end of the 24px label row (hidden when off, so nothing shifts). The unsaved
// change dot is separate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test("a field's revert keeps its 24px (--size-label) when the slot is used, hidden when off", () => {
  const field = read('src/editor/svelte/Field.svelte');
  assert.match(field, /\{#if reset\}/);
  assert.match(field, /class=\{\['tf__reset', reset\.on && 'is-on'\]\}/);
  assert.match(field, /tabindex=\{reset\.on \? 0 : -1\}/);
  assert.match(field, /visibility: hidden;/);
  assert.match(field, /&\.is-on \{[^}]*visibility: visible;/);
  assert.match(field, /\.tf__reset \{[^}]*width: var\(--size-label\);/);
  assert.match(field, /\.tf__reset \{[^}]*margin-left: auto/);
  // not only rendered when on (that would shift the row)
  assert.doesNotMatch(field, /\{#if reset\?\.on\}/);
});
