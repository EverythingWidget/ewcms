import test from 'node:test';
import assert from 'node:assert/strict';


test('popover side: below if it fits, else above, else the side with more room, never over the trigger', async () => {
  const { popoverSide, MIN_H } = await import('../../src/editor/svelte/controls/popover-side.js');
  assert.deepEqual(popoverSide({ full: 200, roomBelow: 300, roomAbove: 500 }), {
    above: false,
    h: 200,
  });
  assert.deepEqual(popoverSide({ full: 400, roomBelow: 300, roomAbove: 500 }), {
    above: true,
    h: 400,
  });
  assert.deepEqual(popoverSide({ full: 600, roomBelow: 300, roomAbove: 420 }), {
    above: true,
    h: 420,
  });
  assert.deepEqual(popoverSide({ full: 600, roomBelow: 430, roomAbove: 420 }), {
    above: false,
    h: 430,
  });
  assert.equal(popoverSide({ full: 600, roomBelow: 400, roomAbove: 400 }).above, false);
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

test('popoverGap: no tip gives 4, tip gives 10, tip plus whole gives 4', async () => {
  const { popoverGap } = await import('../../src/editor/svelte/controls/popover-side.js');
  assert.equal(popoverGap({ tip: false }), 4);
  assert.equal(popoverGap({ tip: false, whole: true }), 4);
  assert.equal(popoverGap({ tip: true }), 10);
  assert.equal(popoverGap({ tip: true, whole: false }), 10);
  assert.equal(popoverGap({ tip: true, whole: true }), 4);
});

test('popoverTipX: centred on the anchor; clamped at both panel edges so the tip never reaches a corner', async () => {
  const { popoverTipX } = await import('../../src/editor/svelte/controls/popover-side.js');
  assert.equal(popoverTipX({ anchorCenter: 100, left: 40, width: 190 }), 52);
  assert.equal(popoverTipX({ anchorCenter: 48, left: 40, width: 190 }), 8);
  assert.equal(popoverTipX({ anchorCenter: 230, left: 40, width: 190 }), 166);
  assert.equal(popoverTipX({ anchorCenter: 40, left: 40, width: 190 }), 8);
  assert.equal(popoverTipX({ anchorCenter: 230, left: 40, width: 190 }) + 16, 182);
});

