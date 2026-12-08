// One reset arrow: ResetArrow.svelte. Field and ColorElement use it. A hand-written
// rotate-left reset button, or a second copy of its look (.tf__reset / .crole__reset), fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (f) => readFileSync(f, 'utf8');
const dir = 'src/editor/svelte/';

test('the reset arrow is ResetArrow.svelte; Field and ColorElement use it', () => {
  const arrow = read(dir + 'ResetArrow.svelte');
  assert.match(arrow, /class=\{\['reset-arrow', shown && 'is-on'\]\}/);
  assert.match(arrow, /fa-rotate-left/);
  assert.match(arrow, /width:\s*var\(--reset-size, 16px\);/);
  assert.match(read(dir + 'Field.svelte'), /import ResetArrow from '\.\/ResetArrow\.svelte'/);
  assert.match(read(dir + 'ColorElement.svelte'), /import ResetArrow from '\.\/ResetArrow\.svelte'/);
});

test('no hand-written reset copy outside ResetArrow', () => {
  const files = readdirSync(dir).filter((f) => f.endsWith('.svelte') && f !== 'ResetArrow.svelte');
  const copies = [];
  for (const f of files) {
    const s = read(dir + f);
    if (/\.tf__reset\b|\.crole__reset\b/.test(s)) copies.push(f + ' styles');
    // a raw button whose icon is rotate-left, the reset arrow
    if (/<button[\s\S]{0,400}fa-rotate-left/.test(s)) copies.push(f + ' markup');
  }
  assert.deepEqual(copies, []);
});
