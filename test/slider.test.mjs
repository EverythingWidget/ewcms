// The shared Slider field (Slider.svelte, a Field of type="slider"): its numbers (svelte/controls/slider.js),
// and the docs entry (the no-hand-written-slider guard is in single-source.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  decimalsOf,
  formatValue,
  keyValue,
  shareOf,
  snap,
  typedValue,
  valueAt,
} from '../src/editor/svelte/controls/slider.js';

const read = (f) => readFileSync(f, 'utf8');
const shade = { min: 0, max: 100, step: 1 };

test('a value snaps to its step and stays in its range', () => {
  assert.equal(snap(49.6, shade), 50);
  assert.equal(snap(-5, shade), 0);
  assert.equal(snap(140, shade), 100);
  assert.equal(snap('x', shade), 0);
  // steps from min, decimals of the step (no float noise)
  assert.equal(snap(0.33, { min: 0, max: 4, step: 0.05 }), 0.35);
  assert.equal(snap(7, { min: 5, max: 100, step: 2 }), 7);
  assert.equal(decimalsOf(0.005), 3);
  assert.equal(decimalsOf(1), 0);
  assert.equal(formatValue(0.5, 0.05), '0.50');
  assert.equal(formatValue(50, 1), '50');
});

test('the fill and the pointer: the handle stays inside the track', () => {
  assert.equal(shareOf(50, shade), 0.5);
  assert.equal(shareOf(150, shade), 1);
  assert.equal(shareOf(5, { min: 5, max: 5 }), 0);
  // a 216px track, 8px edges: 200px of travel
  assert.equal(valueAt(8, 216, shade), 0);
  assert.equal(valueAt(0, 216, shade), 0);
  assert.equal(valueAt(108, 216, shade), 50);
  assert.equal(valueAt(208, 216, shade), 100);
  assert.equal(valueAt(300, 216, shade), 100);
});

test('keys: arrows a step, Shift and Page ten, Home / End the ends; other keys nothing', () => {
  assert.equal(keyValue('ArrowRight', 50, shade), 51);
  assert.equal(keyValue('ArrowDown', 50, shade), 49);
  assert.equal(keyValue('ArrowUp', 50, shade, true), 60);
  assert.equal(keyValue('PageDown', 5, shade), 0);
  assert.equal(keyValue('Home', 50, shade), 0);
  assert.equal(keyValue('End', 50, shade), 100);
  assert.equal(keyValue('ArrowRight', 100, shade), 100);
  assert.equal(keyValue('a', 50, shade), null);
});

test('typed text: a number (comma or %), snapped; anything else nothing', () => {
  assert.equal(typedValue('42', shade), 42);
  assert.equal(typedValue(' 42% ', shade), 42);
  assert.equal(typedValue('0,25', { min: 0, max: 1, step: 0.05 }), 0.25);
  assert.equal(typedValue('250', shade), 100);
  assert.equal(typedValue('', shade), null);
  assert.equal(typedValue('abc', shade), null);
});

test('docs: the Slider entry, the in-progress line done', () => {
  const d = read('docs/building-blocks.md');
  assert.match(d, /\*\*A number on a range\*\*: `Slider\.svelte`/);
  assert.match(d, /~~\*\*Sliders and numbers\.\*\*~~ Done/);
});
