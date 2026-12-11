// A widget's fields in the pop-up: one a row, the image field, Height / Width, no layout numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const readRoot = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('no layout number fields on a widget (placed and sized in the preview)', () => {
  const l = readRoot('src/editor/svelte/widgets/WidgetLayout.svelte');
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

test('Shrink to fit flips on its switch only, not a click on its row (F57)', () => {
  const src = readFileSync(
    new URL('../src/editor/svelte/widgets/WidgetLayout.svelte', import.meta.url),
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
});
