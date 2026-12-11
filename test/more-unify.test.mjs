// One ⋯ menu: the section toolbar's more menu is a Popover (tip, align="end", width 200,
// role="menu"). Its own placeMenu() and .more shell are gone; the items stay local.
// Behaviour: popover-place.test.mjs (align=end, flip) and the wiring below.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (f) => readFileSync(f, 'utf8');
const DIR = 'src/editor/svelte/';
const sources = readdirSync(DIR)
  .filter((f) => f.endsWith('.svelte'))
  .map((f) => [f, read(DIR + f)]);
const others = sources.filter(([f]) => f !== 'sections/SectionToolbar.svelte' && f !== 'controls/Popover.svelte');
const markup = (s) => s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
const styles = (s) =>
  (s.match(/<style[\s\S]*?<\/style>/) || [''])[0]
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

test('SectionToolbar\'s ⋯ menu is a Popover: tip, align=end, width 200, role=menu', () => {
  const s = read(DIR + 'sections/SectionToolbar.svelte');
  const m = markup(s);
  assert.match(m, /import Popover from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Popover\.svelte'/);
  assert.match(m, /\btip\b/);
  assert.match(m, /align="end"/);
  assert.match(m, /width=\{200\}/);
  assert.match(m, /role="menu"/);
  assert.match(m, /role="menuitem"/);
  assert.doesNotMatch(m, /function placeMenu\s*\(/);
  assert.doesNotMatch(m, /hidePopover/);
  assert.doesNotMatch(m, /popover="auto"/);
  assert.doesNotMatch(m, /popovertarget/);
  assert.doesNotMatch(m, /class="more"/);
  assert.doesNotMatch(m, /class=\{\['more'/);
  assert.doesNotMatch(styles(s), /\.more\s*\{/);
  // items stay local
  assert.match(m, /Hide section/);
  assert.match(m, /Duplicate/);
});

test('Popover can be role=menu (the ⋯ menu); it is role=dialog by default', () => {
  const s = read(DIR + 'controls/Popover.svelte');
  assert.match(s, /role = 'dialog'/);
  assert.match(s, /\{role\}/);
  assert.match(markup(s), /\{role\}/);
});

test('no other component writes a ⋯ menu shell of its own (placeMenu, a .more floating panel)', () => {
  for (const [f, s] of others) {
    const m = markup(s);
    assert.doesNotMatch(m, /function placeMenu\s*\(/, `${f}: placeMenu()`);
    const css = styles(s);
    assert.doesNotMatch(css, /\.more\s*\{/, `${f}: a .more rule`);
    assert.doesNotMatch(m, /r\.bottom \+ 4/, `${f}: a hand-written 4px-below menu place`);
  }
});
