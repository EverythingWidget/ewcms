// One help note: InfoHelp.svelte is a Popover with tone="info". Its own place() and .ih__note
// shell are gone, and no other component writes a help-note floating shell. Behaviour:
// info-help.test.mjs (the (i) button, typography, call sites) and popover-place.test.mjs
// (tone, align, width).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (f) => readFileSync(f, 'utf8');
const DIR = 'src/editor/svelte/';
const sources = readdirSync(DIR)
  .filter((f) => f.endsWith('.svelte'))
  .map((f) => [f, read(DIR + f)]);
const others = sources.filter(([f]) => f !== 'InfoHelp.svelte' && f !== 'Popover.svelte');
const markup = (s) => s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
const styles = (s) =>
  (s.match(/<style[\s\S]*?<\/style>/) || [''])[0]
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

test('InfoHelp uses Popover tone="info"; its own place() and .ih__note shell are gone', () => {
  const s = read(DIR + 'InfoHelp.svelte');
  const m = markup(s);
  assert.match(m, /import Popover from '\.\/Popover\.svelte'/);
  assert.match(m, /tone="info"/);
  assert.match(m, /width=\{232\}/);
  assert.doesNotMatch(m, /function place\s*\(/);
  assert.doesNotMatch(m, /function show\s*\(/);
  assert.doesNotMatch(m, /showPopover/);
  assert.doesNotMatch(m, /popover="manual"/);
  assert.doesNotMatch(m, /class="ih__note"/);
  assert.doesNotMatch(styles(s), /\.ih__note\b/);
  // typography stays on an inner wrapper, with no extra pad of its own
  assert.match(styles(s), /\.ih__body \{/);
  assert.doesNotMatch(styles(s), /padding:/);
});

test('no other component writes a help-note floating shell', () => {
  for (const [f, s] of others) {
    const css = styles(s);
    assert.doesNotMatch(css, /\.ih__note\b/, `${f}: a .ih__note rule`);
    assert.doesNotMatch(css, /--c-help-note/, `${f}: a help-note surface of its own`);
    const m = markup(s);
    assert.doesNotMatch(m, /class="ih__note"/, `${f}: class="ih__note"`);
    // the old InfoHelp note: 232px, 8×12 pad, popover=manual, its own show()/place()
    assert.doesNotMatch(s, /const W = 232/, `${f}: a hand-written 232px help note`);
  }
});
