// Popover placement: width (px, anchor, fit) and align (start, center, end), clamped 8px
// inside the pane (the panel, a dialog, or the window). Behaviour of popover-side.js;
// Popover.svelte uses these, with tone="info" from the help-note tokens (no hard-coded hex).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  popoverWidth,
  popoverMaxWidth,
  popoverLeft,
} from '../src/editor/svelte/controls/popover-side.js';

const EDGE = 8;
const box = { left: 0, right: 400, width: 400 };

test('popoverWidth: px, anchor (at least the trigger / min), fit (trigger, content, pane − 16)', () => {
  assert.equal(popoverWidth({ width: 190, triggerW: 80, contentW: 200, maxW: 384 }), 190);
  assert.equal(popoverWidth({ width: 'anchor', min: 190, triggerW: 80, contentW: 40, maxW: 384 }), 190);
  assert.equal(popoverWidth({ width: 'anchor', min: 190, triggerW: 240, contentW: 40, maxW: 384 }), 240);
  // at least the trigger
  assert.equal(popoverWidth({ width: 'fit', triggerW: 152, contentW: 100, maxW: 384 }), 152);
  // grows to the widest option
  assert.equal(popoverWidth({ width: 'fit', triggerW: 152, contentW: 326, maxW: 384 }), 326);
  // caps at the pane minus 16
  assert.equal(popoverWidth({ width: 'fit', triggerW: 152, contentW: 500, maxW: 384 }), 384);
  assert.equal(popoverMaxWidth({ width: 400 }), 384);
  assert.equal(popoverMaxWidth({ left: 0, right: 400 }), 384);
});

test('popoverLeft: start, center, end, then 8px inside the pane', () => {
  // 152-wide trigger at x=12, list 200: start stays at 12; end grows left
  assert.equal(
    popoverLeft({ align: 'start', triggerLeft: 12, triggerW: 152, w: 200, box, edge: EDGE }),
    12,
  );
  assert.equal(
    popoverLeft({ align: 'end', triggerLeft: 200, triggerW: 152, w: 200, box, edge: EDGE }),
    152,
  );
  // centre, then clamped: a 384 list at a right-edge trigger shifts left to 8
  assert.equal(
    popoverLeft({ align: 'center', triggerLeft: 300, triggerW: 80, w: 384, box, edge: EDGE }),
    8,
  );
  // a 384 list on a 152 trigger at x=12: would end at 396, so shift 4 left to stay 8 in
  assert.equal(
    popoverLeft({ align: 'start', triggerLeft: 12, triggerW: 152, w: 384, box, edge: EDGE }),
    8,
  );
});

test('Popover.svelte: tone, align and fit go through the helpers; info is the help-note tokens', () => {
  const pov = readFileSync(new URL('../src/editor/svelte/controls/Popover.svelte', import.meta.url), 'utf8');
  const side = readFileSync(new URL('../src/editor/svelte/controls/popover-side.js', import.meta.url), 'utf8');
  assert.match(pov, /import \{[^}]*popoverWidth[^}]*popoverMaxWidth[^}]*popoverLeft/);
  assert.match(pov, /align = 'center'/);
  assert.match(pov, /tone = 'default'/);
  assert.match(pov, /tone === 'info' && 'tone-info'/);
  assert.match(pov, /width === 'fit'/);
  assert.match(pov, /@include surface\(var\(--c-help-note\)/);
  assert.match(pov, /--pov-ring: var\(--c-help-note-ring\)/);
  assert.match(pov, /--pov-ring: var\(--c-popover-ring\)/);
  // no hard-coded copies of the info colours: they live in the tokens
  assert.doesNotMatch(pov, /#16202[eE]|#26324[aA]/);
  assert.match(side, /export function popoverWidth/);
  assert.match(side, /export function popoverLeft/);
  const tokens = readFileSync(new URL('../src/editor/styles/_tokens.scss', import.meta.url), 'utf8');
  assert.match(tokens, /--c-help-note: #16202e;/);
  assert.match(tokens, /--c-help-note-ring: #26324a;/);
});
