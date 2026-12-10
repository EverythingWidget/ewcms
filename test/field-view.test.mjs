// Field view modes (edit / read / inherit / dim) and the number paths they share.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { atLimit, stepNumber } from '../src/editor/lib/number-step.js';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const field = read('src/editor/svelte/Field.svelte');
const css = read('src/editor/styles/editor.scss');

test('view is edit, read, inherit or dim; inherit and dim do not use disabled on the field', () => {
  assert.match(field, /view = 'edit'/);
  assert.match(field, /view === 'inherit' && 'is-inherit'/);
  assert.match(field, /view === 'dim' && 'is-dim'/);
  assert.match(field, /view === 'read' && 'is-read'/);
  // the whole-field dim is only `disabled` (a setting that can't be used now)
  assert.match(field, /disabled && 'is-disabled'/);
  assert.doesNotMatch(field, /view === 'inherit' && 'is-disabled'|view === 'dim' && 'is-disabled'/);
});

test('read: the control is hidden, the value is text at the end of the label row', () => {
  assert.match(field, /\{#if view === 'read'\}[\s\S]*?<span class="field__value">\{readValue \?\? value\}<\/span>/);
  assert.match(field, /\{#if view !== 'read'\}[\s\S]*?<div class="field__ctrl"/);
  assert.match(css, /\.field__value \{[^}]*margin: 0 0 0 auto;/);
});

test('inherit: the control is dimmed and inert; dim: dimmed but editable', () => {
  assert.match(field, /<div class="field__ctrl" inert=\{view === 'inherit'\}>/);
  // only inherit is inert; dim leaves the control in reach
  assert.doesNotMatch(field, /inert=\{view === 'inherit' \|\| view === 'dim'\}/);
  assert.doesNotMatch(field, /disabled=\{disabled \|\| view === 'inherit'\}/);
  assert.match(
    css,
    /\.field\.is-inherit > \.field__ctrl,\s*\.field\.is-dim > \.field__ctrl \{\s*opacity: var\(--o-disabled\);/,
  );
  // the label is not in the dimmed wrapper
  const labelAt = field.indexOf('class="field__label"');
  const ctrlAt = field.indexOf('class="field__ctrl"');
  assert.ok(labelAt > 0 && ctrlAt > labelAt, 'the label is outside tf__ctrl');
});

test('a number field shows its unit and steps through onvalue, clamped', () => {
  assert.match(field, /\{#if unit\}<span class="number-field__unit">\{unit\}<\/span>\{\/if\}/);
  assert.match(css, /\.number-field__unit \{/);
  assert.match(field, /if \(numEl\) numEl\.value = String\(next\);\s*put\(next\);/);
  assert.equal(stepNumber({ value: 0.8, min: 0, max: 4, step: 0.05, dir: 1 }), 0.85);
  assert.equal(stepNumber({ value: 40, min: -200, max: 200, step: 1, dir: -1 }), 39);
  assert.equal(atLimit({ value: 0, min: 0, dir: -1 }), true);
});

test('a text field with suggestions gets a datalist', () => {
  assert.match(field, /list=\{suggestions\.length \? `\$\{uid\}-list` : undefined\}/);
  assert.match(field, /\{#if suggestions\.length\}[\s\S]*?<datalist id="\{uid\}-list">/);
});
