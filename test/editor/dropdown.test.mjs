import test from 'node:test';
import assert from 'node:assert/strict';
import { firstOption, lastOption, nextOption } from '../../src/editor/svelte/controls/dropdown-nav.js';

const OPTS = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B', disabled: true },
  { value: 'c', label: 'C' },
  { value: 'd', label: 'D' },
];

test('nextOption wraps and skips disabled list items', () => {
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

