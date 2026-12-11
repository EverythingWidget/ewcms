// The segments box (a contenteditable field of chips): renderSegments draws a property chip as {name}
// and typed text after it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { renderSegments } from '../src/editor/svelte/fields/segments-input.js';

test('a property chip reads {name} and the typed text follows it', () => {
  const { document } = parseHTML('<div id="x"></div>');
  const el = document.getElementById('x');
  renderSegments(el, [{ property: 'role' }, { t: ' here' }], new Set(['role']));
  assert.equal(el.querySelector('[data-property="role"]').textContent, '{role}');
  assert.match(el.textContent, / here$/);
});
