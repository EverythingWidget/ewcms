// A section's settings pop-up (a card's double click or the toolbar's gear).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (f) => readFileSync(new URL(`../src/editor/${f}`, import.meta.url), 'utf8');
const panel = src('svelte/content/ContentPanel.svelte');

test('one settings pop-up at a time; it goes with its section', () => {
  assert.match(panel, /onsection=\{openSectionPopup\}/);
  assert.match(panel, /function openWidget\(id\) \{\s*selectWidgets\(\[id\]\);\s*openPopup\(\);/);
  assert.match(panel, /sections\.some\(\(s\) => s\?\.id === ui\.section\)/);
});

test('the toolbar: a gear, pressed while open', () => {
  const tb = src('svelte/sections/SectionToolbar.svelte');
  assert.match(tb, /aria-pressed=\{ui\.section === s\.id\}/);
});
