import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { chipHtml, renderSegments } from '../../src/editor/svelte/fields/segments-input.js';

test('a property chip reads {name} and the typed text follows it', () => {
  const { document } = parseHTML('<div id="x"></div>');
  const el = document.getElementById('x');
  renderSegments(el, [{ property: 'role' }, { t: ' here' }], new Set(['role']));
  assert.equal(el.querySelector('[data-property="role"]').textContent, '{role}');
  assert.match(el.textContent, / here$/);
});

test('a dotted name is not marked unknown while typing', () => {
  const names = new Set(['title']);
  assert.match(chipHtml({ property: 'missing' }, names), /is-unknown/);
  assert.doesNotMatch(chipHtml({ property: 'people.@count' }, names), /is-unknown/);
});
