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

