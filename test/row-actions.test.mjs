// A list row's action buttons rest faint and brighten with the row: one mixin,
// row-actions, in src/editor/styles/_mixins.scss. PageRow, WidgetRow, ListItemRow,
// ListField and ImageList include it. A hand-written copy (color on those Buttons
// at rest or on row hover) fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const read = (f) => readFileSync(f, 'utf8');
const mixin = read('src/editor/styles/_mixins.scss');
const rows = [
  'src/editor/svelte/PageRow.svelte',
  'src/editor/svelte/WidgetRow.svelte',
  'src/editor/svelte/ListItemRow.svelte',
  'src/editor/svelte/ListField.svelte',
  'src/editor/svelte/ImageList.svelte',
];

test('row-actions is the one mixin for resting row action buttons', () => {
  assert.match(mixin, /@mixin row-actions\(\$buttons\)/);
  assert.match(mixin, /color:\s*var\(--c-text-faint\)/);
  assert.match(mixin, /&:is\(:hover, :focus-within, \.is-selected, \.is-lifted/);
  for (const f of rows) {
    assert.match(read(f), /@include row-actions\(/, `${f} does not include row-actions`);
  }
});

test('no hand-written row-action button color outside the mixin', () => {
  const files = [
    ...readdirSync('src/editor/svelte')
      .filter((f) => f.endsWith('.svelte'))
      .map((f) => 'src/editor/svelte/' + f),
    ...readdirSync('src/editor/styles')
      .filter((f) => f.endsWith('.scss') && f !== '_mixins.scss')
      .map((f) => 'src/editor/styles/' + f),
  ];
  const copies = [];
  for (const f of files) {
    const css = read(f)
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '')
      .replace(/@include row-actions\([^)]*\)/g, '');
    for (const m of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      const sel = m[1];
      const body = m[2];
      if (!/\.button\b/.test(sel)) continue;
      if (!/color\s*:\s*var\(--c-text-faint\)/.test(body)) continue;
      copies.push(`${f}: ${sel.trim().replace(/\s+/g, ' ').slice(0, 120)}`);
    }
  }
  assert.deepEqual(copies, []);
});
