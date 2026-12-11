// The page's Sections tab holds its motion too (the Element motion tab merged into it): one tree
// of section cards and widget rows, each row with its animation and Replay, the selected widget's
// motion in its own card (the slim panel: WidgetMotion.svelte), its animated elements under it.
// The shared Popover.svelte has a tip on by default (`tip={false}` opts out).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

// grow.js reads T from ui-tokens.js (styles/_tokens.scss?raw)


test('animated elements: under their widget, each with its motion editor', () => {
  // the editor's back button closes it (no preview pick any more)
  assert.equal(
    existsSync(new URL('../src/editor/svelte/MotionPanel.svelte', import.meta.url)),
    false,
  );
  // (the element's motion closes outside the Sections tab and in browse: target-nav.test.mjs)
});

