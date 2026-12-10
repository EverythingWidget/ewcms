// A widget's fields in the pop-up: one a row, the image field, Height / Width, no layout numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../src/editor/svelte/${f}`, import.meta.url), 'utf8');
const readRoot = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test("a widget's own fields: one a row (only list items pair halves)", () => {
  const g = read('GroupFields.svelte');
  assert.match(g, /\{#each run\.fields as f \(f\.edit\)\}\{@render field\(f, false\)\}/);
  assert.match(g, /pairedHalves\(fields\)/); // a list item's rows
});

test('the image field in the pop-up: its fill, a 12% thumb, 35% text and icons, a hover wash', () => {
  // the image reads the role colours; the pop-up (a surface) sets them
  const f = read('Field.svelte');
  assert.match(f, /\.field__image \{[^}]*background: var\(--field-bg\);/);
  assert.match(f, /background: var\(--field-tile\);/);
  const p = read('SettingsPopup.svelte');
  assert.match(p, /@include surface\(/);
  // card / image buttons use Button.svelte: field-bg fill, field-hover on hover
  const b = read('Button.svelte');
  assert.match(b, /background: var\(--field-bg\);/);
  assert.match(
    b,
    /&:hover:not\(:disabled, \[aria-disabled\]\) \{\s*background: var\(--field-hover\);/,
  );
});

test('Height / Width: joined, no padding or gaps, 40px buttons, a hover wash', () => {
  const s = read('SegmentedControl.svelte');
  const hset = s.match(/\n {2}:global\(\.segmented-control__hset\) \{[^}]*\}/)[0];
  assert.doesNotMatch(hset, /gap|padding/);
  assert.match(hset, /overflow: hidden/);
  const btn = s.match(/\n {2}:global\(\.segmented-control__hset-btn\) \{[\s\S]*?\n {2}\}/)[0];
  assert.match(btn, /width: 40px/);
  assert.match(btn, /border-radius: 0/);
  assert.match(
    s,
    /:global\(\.segmented-control__hset-btn:hover\) \{\s*color: var\(--text-strong\);\s*background: var\(--field-hover\);/,
  );
  // SectionSettings and WidgetLayout (the Layer) use it as it is: no group look of their own
  assert.doesNotMatch(read('SectionSettings.svelte'), /\.segmented-control__hset/);
  assert.doesNotMatch(read('WidgetLayout.svelte'), /\.segmented-control__hset/);
});

test('no layout number fields on a widget (placed and sized in the preview)', () => {
  const l = readRoot('src/editor/svelte/WidgetLayout.svelte');
  for (const label of [
    'Width (columns)',
    'Left (column)',
    'Top (row)',
    'Gap (rows)',
    'label="Rows"',
  ])
    assert.ok(!l.includes(label), label);
  assert.match(l, /label="Follows"/);
  assert.match(l, /\{leader\}, gap \{link\.gap\}/);
  const ops = readRoot('src/editor/layout-ops.js');
  assert.ok(!/export function (setColumns|setGap)\b/.test(ops));
});

test('half fields shrink inside the pop-up: .fields items and inputs have min-width 0', () => {
  const css = readRoot('src/editor/styles/editor.scss');
  const fields = css.match(/\.fields \{[\s\S]*?\n\}/)[0];
  assert.match(fields, /> \* \{[\s\S]*?min-width: 0;/);
  assert.match(css, /\.field \{[\s\S]*?min-width: 0;/);
  assert.match(css, /\.field__input \{[\s\S]*?min-width: 0;/);
  const lf = read('ListField.svelte');
  assert.match(lf, /\.list-field \{[\s\S]*?min-width: 0;/);
  assert.match(lf, /\.list-field__item \{[\s\S]*?min-width: 0;/);
});

test('Button icon-only: an icon with no text is 32×32 and keeps its look', () => {
  const b = read('Button.svelte');
  assert.match(b, /const solo = \$derived\(!!icon && !children && !label\)/);
  assert.match(b, /\.button--solo \{[^}]*width: var\(--btn-height, var\(--size-control\)\);[^}]*padding: 0;/);
  // the shape sets no fill: a filled default icon-only button keeps the default fill and ring
  assert.doesNotMatch(b.split('.button--solo {')[1].split('}')[0], /background:|box-shadow:|color:/);
  // its accessible name is aria-label
  assert.match(b, /aria-label=\{ariaLabel\}/);
});

test('Shrink to fit flips on its switch only, not a click on its row (F57)', () => {
  const src = readFileSync(
    new URL('../src/editor/svelte/WidgetLayout.svelte', import.meta.url),
    'utf8',
  );
  // a Field without `wrap` is a div: the switch is in its label row, the row is no <label>
  assert.match(src, /<Field label="Shrink to fit" labelId="\{uid\}-scale">/);
  assert.doesNotMatch(src, /<Field label="Shrink to fit"[^>]*\bwrap\b/);
});

test("a stray drag of an Auto widget's edge keeps Auto height; a real one says so, with Undo (F58)", () => {
  const ov = readFileSync(new URL('../src/editor/overlay-drag.js', import.meta.url), 'utf8');
  assert.match(ov, /const STRAY_ROWS = 2;/);
  assert.match(ov, /const moved = !stray &&/);
  const main = readFileSync(new URL('../src/editor/main.js', import.meta.url), 'utf8');
  assert.match(main, /if \(size === 'rows'\) undoToast\(store, `Auto height off/);
});
