// The pages list's head: the area's head (AreaHead.svelte: Back to areas, Pages) with a square +.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../src/editor/svelte/content/PagesList.svelte', import.meta.url), 'utf8');

test("the list's head: the area's head (Back to areas, Pages) holding the one +", () => {
  assert.match(src, /icon="plus" aria-label="Add page"/);
  assert.equal(src.match(/label="Add page"/g).length, 1);
  assert.match(src, /<AreaHead id="pages" \{actions\} trailing=\{addPage\} \/>/);
});

test('G18: the whole page row drags (to reorder), not from its buttons', () => {
  assert.match(src, /if \(e\.target\.closest\('\.button, \.pages-list__ask, input, select, a, label'\)\) return;/);
  assert.match(src, /onpointerdown=\{\(e\) => \{\s*if \(j < 0\) return;/);
});

test('F114: picking Header or Footer under Site opens it for editing', () => {
  assert.match(src, /if \(row\.part && !row\.itemTemplate\) return open\(row\);/);
  assert.match(src, /openTitle=\{r\.part\s*\? `Open the \$\{r\.title\}`/);
});
