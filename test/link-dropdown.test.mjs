// The link dropdown (the Page tab of LinkField): pinned No link, a search, Pages and Items groups that scroll
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sel = readFileSync('src/editor/svelte/Select.svelte', 'utf8');
const lf = readFileSync('src/editor/svelte/LinkField.svelte', 'utf8');

test('link dropdown: grouped, pinned, searchable', () => {
  assert.match(lf, /pinned: true/);
  // an external link is the URL tab now, not a pick in this list
  assert.doesNotMatch(lf, /External (link|URL)/);
  assert.match(lf, /group: 'Pages'/);
  assert.match(lf, /group: 'Items'/);
  assert.equal((lf.match(/search=\{SEARCH\}/g) || []).length, 1);
  assert.match(sel, /search = ''/);
  assert.match(sel, /class="select__input"/);
  assert.match(readFileSync('src/editor/svelte/Dropdown.svelte', 'utf8'), /dropdown__scroll/);
  assert.match(sel, /select__mark/);
  assert.match(
    sel,
    /\.select__path\s*\{[^}]*--fs-xs[^}]*--c-text-muted|\.select__path\s*\{[^}]*--c-text-muted[^}]*--fs-xs/s,
  );
  assert.doesNotMatch(sel, /var\(--c-fill\)/);
});
