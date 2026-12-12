// The shared popover (Popover.svelte): portalled, fixed, centred 4px under its trigger, 8px inside
// the popup; Aspect's ratios and the Placement picker (PlacementPicker.svelte) use it
import test from 'node:test';
import assert from 'node:assert/strict';


test('popover side: below if it fits, else above, else the side with more room, never over the trigger', async () => {
  const { popoverSide, MIN_H } = await import('../src/editor/svelte/controls/popover-side.js');
  // fits below: below, as tall as it is
  assert.deepEqual(popoverSide({ full: 200, roomBelow: 300, roomAbove: 500 }), {
    above: false,
    h: 200,
  });
  // not below, fits above
  assert.deepEqual(popoverSide({ full: 400, roomBelow: 300, roomAbove: 500 }), {
    above: true,
    h: 400,
  });
  // neither fits (the 288px picker at 400x844): the side with more room, as tall as that side has,
  // the content scrolls inside it; the tip stays (it is fully on a side)
  assert.deepEqual(popoverSide({ full: 600, roomBelow: 300, roomAbove: 420 }), {
    above: true,
    h: 420,
  });
  assert.deepEqual(popoverSide({ full: 600, roomBelow: 430, roomAbove: 420 }), {
    above: false,
    h: 430,
  });
  // a tie: below
  assert.equal(popoverSide({ full: 600, roomBelow: 400, roomAbove: 400 }).above, false);
  // a side with almost no room: at least MIN_H (it runs past the window's edge, not over the trigger)
  assert.equal(MIN_H, 160);
  assert.deepEqual(popoverSide({ full: 600, roomBelow: 40, roomAbove: 90 }), {
    above: true,
    h: MIN_H,
  });
  assert.deepEqual(popoverSide({ full: 100, roomBelow: -20, roomAbove: -50 }), {
    above: false,
    h: 100,
  });
});

