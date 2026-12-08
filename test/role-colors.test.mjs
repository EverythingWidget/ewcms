// Role colors: the section's class comes from roleColorsName, not from a key named colorTheme.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sectionClass } from '../src/render/layout/index.js';

test('a leftover colorTheme is not read: the class comes only from roleColorsName', () => {
  assert.equal(sectionClass({ colorTheme: 'light' }), 'sec');
  assert.equal(sectionClass({ roleColorsName: 'light' }), 'sec rc-light');
});
