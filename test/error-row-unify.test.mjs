// One field-validation error: ErrorRow.svelte (a Hint that grows in). No reserved slot, no
// hand-written error line under a field. Behaviour: error-row.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { svelteNames } from './helpers/svelte-files.mjs';

const read = (f) => readFileSync(f, 'utf8');
const DIR = 'src/editor/svelte/';
const files = svelteNames().filter((f) => f.endsWith('.svelte'));
const code = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/<style[\s\S]*?<\/style>/g, '');

// (the toolbar's link box shows its error through LinkField, a Field)
const CALLERS = ['fields/Field.svelte', 'widgets/WidgetSource.svelte'];

test('ErrorRow is the one field-error row: callers import it, and it is the Hint + grow', () => {
  const row = read(DIR + 'controls/ErrorRow.svelte');
  assert.match(row, /import Hint from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Hint\.svelte'/);
  assert.match(row, /import \{ grow \} from '\.\.\/\.\.\/lib\/grow\.js'/);
  assert.match(row, /transition:grow/);
  assert.match(row, /<Hint tone="error" flush>/);
  assert.match(row, /display: flow-root/);
  assert.match(row, /prefers-reduced-motion|grow\.js/);
  assert.match(row, /\{#if text\}/);
  for (const f of CALLERS) {
    const s = read(DIR + f);
    assert.match(s, /import ErrorRow from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)ErrorRow\.svelte'/, f);
    assert.match(s, /<ErrorRow\b/, f);
  }
});

test('no reserved error slot, no hand-written field-error line', () => {
  for (const f of files) {
    const s = read(DIR + f);
    const m = code(s);
    assert.doesNotMatch(m, /error-slot/, `${f}: error-slot`);
    assert.doesNotMatch(m, /class="[^"]*widget-toolbar__err/, `${f}: widget-toolbar__err`);
    assert.doesNotMatch(s, /\.error-slot\b/, `${f}: .error-slot rule`);
    assert.doesNotMatch(s, /\.widget-toolbar__err\b/, `${f}: .widget-toolbar__err rule`);
  }
  assert.doesNotMatch(read(DIR + 'fields/GroupFields.svelte'), /min-height:\s*32px/);
});

test('every field errorHint is Field’s error prop (ErrorRow), not a sibling Hint', () => {
  const groups = read(DIR + 'fields/GroupFields.svelte');
  assert.match(groups, /error=\{f\.errorHint \? f\.errorHint\(/);
  assert.doesNotMatch(code(groups), /<Hint\b/);
  assert.match(read(DIR + 'fields/Field.svelte'), /error = ''/);
  assert.match(read(DIR + 'fields/Field.svelte'), /<ErrorRow message=\{error\} \/>/);
});
