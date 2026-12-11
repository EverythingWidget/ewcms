// Field view modes (edit / read / inherit / dim) and the number paths they share.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atLimit, stepNumber } from '../src/editor/lib/number-step.js';


test('a number field shows its unit and steps through onvalue, clamped', () => {
  assert.equal(stepNumber({ value: 0.8, min: 0, max: 4, step: 0.05, dir: 1 }), 0.85);
  assert.equal(stepNumber({ value: 40, min: -200, max: 200, step: 1, dir: -1 }), 39);
  assert.equal(atLimit({ value: 0, min: 0, dir: -1 }), true);
});

