// The ease picker opens in the shared popover: a select's width, neutral selection, the roles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../src/editor/${p}`, import.meta.url), 'utf8');

test('EasePicker: the grid in Popover, anchored to its toggle at its width', () => {
  const s = read('svelte/animations/EasePicker.svelte');
  assert.match(s, /import Popover from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Popover\.svelte';/);
  assert.match(
    s,
    /<Popover\s+\{open\}\s+anchor=\{btn\}\s+width="anchor"\s+min=\{GRID_W\}[\s\S]*?onclose=/,
  );
  assert.match(s, /min=\{GRID_W\}/);
  assert.match(s, /const GRID_W = 4 \* 62 \+ 3 \* 4 \+ 2 \* 8;/);
  assert.match(s, /<Popover[\s\S]*class="ease__grid"[\s\S]*<\/Popover>/);
  assert.match(read('svelte/controls/popover-side.js'), /width === 'anchor'/);
  assert.match(read('svelte/controls/popover-side.js'), /Math\.max\(triggerW, min\)/);
});
