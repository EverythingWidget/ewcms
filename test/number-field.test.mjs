// A number field (Field.svelte type="number"): the value, then − and + (32 x 32, flush right),
// stepping from the value shown (an inherited placeholder too), clamped to min / max.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atLimit, shownNumber, stepNumber } from '../src/editor/lib/number-step.js';


test('a click steps the value by its step, clamped to min / max', () => {
  assert.equal(stepNumber({ value: 8, min: 1, max: 30, dir: 1 }), 9);
  assert.equal(stepNumber({ value: 8, min: 1, max: 30, dir: -1 }), 7);
  assert.equal(stepNumber({ value: 10, step: 5, dir: 1 }), 15);
  // past a limit: the limit; at it: nothing to do
  assert.equal(stepNumber({ value: 40, max: 30, dir: -1 }), 30);
  assert.equal(stepNumber({ value: 1, min: 1, dir: -1 }), null);
  assert.equal(stepNumber({ value: 30, max: 30, dir: 1 }), null);
  // a step that isn't a positive number: 1
  assert.equal(stepNumber({ value: 2, step: 0, dir: 1 }), 3);
});

test('decimal steps round away float noise', () => {
  assert.equal(stepNumber({ value: 0.1, step: 0.1, dir: 1 }), 0.2);
  assert.equal(stepNumber({ value: 0.2, step: 0.1, dir: 1 }), 0.3);
  assert.equal(stepNumber({ value: 1.15, step: 0.05, dir: -1 }), 1.1);
  assert.equal(stepNumber({ value: 0.92, step: 0.05, dir: 1 }), 0.97);
});

test('an empty field steps from its inherited placeholder, else from min (or 0)', () => {
  // phone rows follow desktop 8 (placeholder "8"): + stores 9, − stores 7
  assert.equal(stepNumber({ value: undefined, placeholder: '8', min: 1, dir: 1 }), 9);
  assert.equal(stepNumber({ value: undefined, placeholder: '8', min: 1, dir: -1 }), 7);
  // a placeholder that is not a number ("Theme's"): + gives min + step, − gives min
  assert.equal(stepNumber({ placeholder: "Theme's", min: 1, max: 30, dir: 1 }), 2);
  assert.equal(stepNumber({ placeholder: "Theme's", min: 1, max: 30, dir: -1 }), 1);
  assert.equal(stepNumber({ dir: 1 }), 1);
  // an inherited value at the limit: − still stores the limit (it becomes the field's own)
  assert.equal(stepNumber({ placeholder: '0', min: 0, dir: -1 }), 0);
  assert.equal(shownNumber('', '8'), 8);
  assert.equal(shownNumber(3, '8'), 3);
  assert.equal(shownNumber(undefined, 'abc'), null);
});

test('− is disabled at min, + at max (the shown value, inherited too)', () => {
  assert.equal(atLimit({ value: 1, min: 1, dir: -1 }), true);
  assert.equal(atLimit({ value: 2, min: 1, dir: -1 }), false);
  assert.equal(atLimit({ value: 30, max: 30, dir: 1 }), true);
  assert.equal(atLimit({ placeholder: '30', max: 30, dir: 1 }), true);
  assert.equal(atLimit({ placeholder: "Theme's", min: 1, dir: -1 }), false);
  assert.equal(atLimit({ value: 5, dir: 1 }), false);
});

