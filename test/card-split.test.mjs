// The docs name Card, Collapsible and SectionCard as docs/building-blocks.md describes them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const docs = readFileSync(new URL('../docs/building-blocks.md', import.meta.url), 'utf8');

test('docs name Card, Collapsible as a Card that opens and closes, and SectionCard on Card', () => {
  assert.match(docs, /A titled box that never closes[\s\S]*?Card\.svelte/);
  assert.match(docs, /A Card that opens and closes[\s\S]*?Collapsible\.svelte/);
  assert.match(docs, /SectionCard\.svelte.*, built on Card/);
});
