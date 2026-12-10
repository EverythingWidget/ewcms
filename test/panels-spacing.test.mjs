// The panels a step apart; an image row link without a label above.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('the panels a step apart; an image row link without a label above', () => {
  const tokens = read('src/editor/styles/_tokens.scss');
  for (const [k, v] of [
    ['rows', 8],
    ['items', 12],
    ['cards', 20],
  ])
    assert.match(tokens, new RegExp(`--gap-${k}: ${v}px;`));
  // #46: --gap-fields and --gap-label are aliases of a --space-* token (16px, 8px)
  assert.match(tokens, /--gap-fields: var\(--space-4\);/);
  assert.match(tokens, /--space-4: 16px;/);
  assert.match(tokens, /--gap-label: var\(--space-2\);/);
  assert.match(read('src/editor/styles/editor.scss'), /gap: var\(--gap-fields\);/);
  const link = read('src/editor/svelte/LinkField.svelte');
  // (an image row's link: no label above, the list names itself)
  assert.match(link, /<Field[^>]*bare=\{inline \|\| !!apply\}/);
  assert.match(link, /<Select[^>]*placeholder=\{inline \? label : 'Pick…'\}\s+aria-label=\{label\}/);
  assert.match(read('src/editor/svelte/GroupFields.svelte'), /\{ inline: true \}/);
});
