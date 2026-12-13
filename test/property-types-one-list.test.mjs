// #144: the property types are one list (PROPERTY_TYPES). The "Show only" property choices and the
// Properties tab's type names are built from it and stay as they were.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { showOnlyFields } from '../src/widgets/list/show-only.js';
import { PROPERTY_TYPE_NAMES } from '../src/editor/lib/source-edit.js';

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

test('#144: the Properties tab names its types as before', () => {
  assert.deepEqual(PROPERTY_TYPE_NAMES, {
    text: 'Text',
    multiline: 'Multiline',
    number: 'Number',
    image: 'Image',
    images: 'Images',
    link: 'Link',
    boolean: 'Yes / no',
    date: 'Date',
  });
});
