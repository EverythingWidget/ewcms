// Card is a titled box that never closes; Collapsible is a Card that opens and closes.
// SectionCard is built on Card. No always-open / onenter mode on Collapsible; card chrome
// (the title bar / body / foot markup) is only written in Card.svelte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { svelteNames } from './helpers/svelte-files.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (rel) => readFileSync(join(root, rel), 'utf8');
const svelteDir = join(root, 'src/editor/svelte');

const CHROME = /class=\{\['(?:card|collapsible)__(?:bar|clip|inner|foot|toggle|title|head)/;
const CHROME_ATTR = /class="(?:card|collapsible)__(?:bar|clip|inner|foot|toggle|title|head)/;

test('Collapsible has no always-open / onenter prop, and composes Card', () => {
  const col = src('src/editor/svelte/controls/Collapsible.svelte');
  assert.match(col, /import Card from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Card\.svelte'/);
  assert.match(col, /<Card[\s\S]*?\/>|<Card[\s\S]*?>[\s\S]*<\/Card>/);
  assert.doesNotMatch(col, /\bonenter\b/);
  assert.doesNotMatch(col, /always open|always-open|toggle--card|data-card=\{/);
});

test('SectionCard is built on Card, not Collapsible', () => {
  const card = src('src/editor/svelte/sections/SectionCard.svelte');
  assert.match(card, /import Card from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Card\.svelte'/);
  assert.match(card, /<Card[\s\S]*onenter=\{onsection\}/);
  assert.doesNotMatch(card, /import Collapsible from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Collapsible\.svelte'/);
  assert.doesNotMatch(card, /<Collapsible\b/);
});

test('card chrome markup is only written in Card.svelte', () => {
  const hits = [];
  for (const f of svelteNames().filter((n) => n.endsWith('.svelte'))) {
    if (f === 'controls/Card.svelte') continue;
    const text = readFileSync(join(svelteDir, f), 'utf8');
    // the caret is Collapsible's open/close control, not card chrome
    const markup = text.split('<style')[0];
    if (CHROME.test(markup) || CHROME_ATTR.test(markup)) hits.push(f);
  }
  assert.deepEqual(hits, [], `hand-rolled card bars: ${hits.join(', ')}`);
});

test('docs name Card, Collapsible as a Card that opens and closes, and SectionCard on Card', () => {
  const docs = src('docs/building-blocks.md');
  assert.match(docs, /A titled box that never closes[\s\S]*?Card\.svelte/);
  assert.match(docs, /A Card that opens and closes[\s\S]*?Collapsible\.svelte/);
  assert.match(docs, /SectionCard\.svelte.*, built on Card/);
});
