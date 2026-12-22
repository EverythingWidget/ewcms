import { test } from 'node:test';
import assert from 'node:assert/strict';
import { showOnlyFields } from '../../src/widgets/list/show-only.js';

test('#144: Show only offers text, number, choice, boolean and date properties', () => {
  const types = [
    'text',
    'words',
    'multiline',
    'number',
    'image',
    'images',
    'link',
    'choice',
    'boolean',
    'date',
  ];
  const schema = { properties: types.map((type) => ({ key: type, type })) };
  assert.deepEqual(
    showOnlyFields(schema).map((f) => f.key),
    ['text', 'number', 'choice', 'boolean', 'date'],
  );
});
