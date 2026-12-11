// Dropdown: one option list on the Popover shell (no tip, 4px gap, width="fit").
// Behaviour that fails on the old Select / Style shells: arrow / Home / End movement,
// a reserved tick on the right edge, the selected tint token, and width="fit"
// (at least the trigger, as wide as the content, at most the pane minus 16px).
import test from 'node:test';
import assert from 'node:assert/strict';
import { firstOption, lastOption, nextOption } from '../src/editor/svelte/controls/dropdown-nav.js';
import { popoverLeft, popoverMaxWidth, popoverWidth } from '../src/editor/svelte/controls/popover-side.js';


const OPTS = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B', disabled: true },
  { value: 'c', label: 'C' },
  { value: 'd', label: 'D' },
];

test('nextOption wraps and skips disabled rows', () => {
  assert.equal(nextOption(OPTS, 0, 1), 2);
  assert.equal(nextOption(OPTS, 2, 1), 3);
  assert.equal(nextOption(OPTS, 3, 1), 0);
  assert.equal(nextOption(OPTS, 0, -1), 3);
  assert.equal(nextOption(OPTS, 2, -1), 0);
  assert.equal(firstOption(OPTS), 0);
  assert.equal(lastOption(OPTS), 3);
  assert.equal(firstOption([{ value: 'x', disabled: true }]), -1);
  assert.equal(nextOption([], 0, 1), -1);
});

test('width="fit" is at least the trigger, as wide as the content, at most the pane minus 16px', () => {
  // a 109px trigger, 236px of content, a 400px pane: 236
  const maxW = popoverMaxWidth({ width: 400 }, 8);
  assert.equal(maxW, 384);
  assert.equal(popoverWidth({ width: 'fit', triggerW: 109, contentW: 236, maxW }), 236);
  // a wide trigger: at least the trigger
  assert.equal(popoverWidth({ width: 'fit', triggerW: 300, contentW: 180, maxW }), 300);
  // a wide list in a 400px pane: clamped to pane − 16
  assert.equal(popoverWidth({ width: 'fit', triggerW: 109, contentW: 520, maxW }), 384);
  // in a 320px dialog: clamp to the dialog, not the window
  const dialog = popoverMaxWidth({ left: 40, right: 360, width: 320 }, 8);
  assert.equal(dialog, 304);
  assert.equal(popoverWidth({ width: 'fit', triggerW: 288, contentW: 500, maxW: dialog }), 304);
});

test('align=end pins the list to the trigger\'s right edge, then stays 8px inside the pane', () => {
  const box = { left: 16, right: 416, width: 400 };
  // compact 104px trigger at x=292, list 236px: right edges line up (292+104-236=160)
  assert.equal(
    popoverLeft({ align: 'end', triggerLeft: 292, triggerW: 104, w: 236, box, edge: 8 }),
    160,
  );
  // a list that would run past the pane is clamped 8px in
  assert.equal(
    popoverLeft({ align: 'end', triggerLeft: 350, triggerW: 104, w: 236, box, edge: 8 }),
    416 - 8 - 236,
  );
});

