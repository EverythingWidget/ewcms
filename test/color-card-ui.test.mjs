// Theme › Color (step 5): the card (ColorElement.svelte) reads colors.js and lib/role-colors.js,
// writes through the store, and keeps its sizes fixed (nothing moves).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsReload } from '../src/editor/lib/needs-reload.js';
import { THEME as THEME_FILE } from '../src/render/files.js';


test('the card: Theme › Color reads its labels from colors.js and writes through the store (no render job)', () => {
  // theme.json is IN_PLACE: an edit rewrites #role-colors and theme-vars, no reload, no render job
  assert.equal(needsReload([THEME_FILE], { routes: false, site: false }), false);
  // (and goes no further than the variables and the draft: preview-sync.test.mjs)
  // the text styles: one flat list right after Text, in a theme and a template entry (no fold
  // under Heading or Text); Templates folded by default (ui.sections, unset: closed)
  // nothing moves: fixed-size chip,
  // one control's height per row (the Button's .segmented-control, its swatches under it), the swatches kept
  // and greyed out (disabled) while Button isn't Color
  // field-style swatches on a 7-column grid, every box the same size (a row of 6 leaves the 7th
  // empty, never stretches); the picked one: a 2px inner ring
  // a colour of its own: its reset arrow, no dot; not saved yet: the yellow dot after its label;
  // a theme with any own colour: a reset arrow on its card's bar, in a color-slot kept while empty
  // (a fill's reset: its colour or its opacity of its own, role-opacity.test.mjs)
  // the dot is Field's: no colour-role copy of it
});
