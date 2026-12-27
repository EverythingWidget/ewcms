import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROPERTY_FITS,
  PROPERTY_TYPES,
  FORMAT_TYPES,
  SOURCE_PROPERTY_TYPES,
  SETTING_TYPES,
  blankOf,
  controlOf,
  parseInput,
  storedAs,
} from '../../src/render/content/property-types.js';
import { checkSchema, newItemOf } from '../../src/render/content/schemas.js';
import { WIDGET_TYPES } from '../../src/widgets/index.js';

test('property types: one list; schemas and widget settings use its names', () => {
  assert.deepEqual(Object.keys(PROPERTY_TYPES), [
    'text',
    'words',
    'multiline',
    'rich',
    'section',
    'number',
    'image',
    'images',
    'link',
    'choice',
    'boolean',
    'date',
  ]);
  assert.deepEqual(SOURCE_PROPERTY_TYPES, [
    'text',
    'multiline',
    'rich',
    'section',
    'number',
    'image',
    'images',
    'link',
    'choice',
    'boolean',
    'date',
  ]);
  assert.deepEqual(SETTING_TYPES, ['text', 'words', 'multiline', 'number', 'image']);
  assert.deepEqual(FORMAT_TYPES, ['text', 'words', 'multiline', 'link']);
  for (const old of ['longtext', 'photo', 'photos'])
    assert.match(checkSchema({ title: 'a', properties: [{ key: 'a', type: old }] })[0], /"type"/);
  for (const list of Object.values(PROPERTY_FITS))
    for (const t of list) assert.ok(SOURCE_PROPERTY_TYPES.includes(t), t);
  const kinds = new Set(['rich', 'select', 'seg', 'spot', 'source', 'boolean']);
  for (const w of Object.values(WIDGET_TYPES))
    for (const f of w.settings || [])
      if (!kinds.has(f.type) && f.type) assert.ok(SETTING_TYPES.includes(f.type), f.type);
});

test('property types: stored value, editor input, blank, parse', () => {
  assert.equal(storedAs('number'), 'number');
  assert.equal(storedAs('multiline'), 'string');
  assert.equal(storedAs('seg'), 'string');
  assert.equal(controlOf('choice'), 'select');
  assert.equal(controlOf('link'), 'link');
  assert.equal(storedAs('link'), 'link');
  assert.equal(controlOf('images'), 'image');
  assert.deepEqual(['text', 'number', 'boolean', 'images', 'x'].map(blankOf), [
    '',
    0,
    false,
    [],
    '',
  ]);
  assert.notEqual(blankOf('images'), blankOf('images'), 'a new list each time');
  assert.equal(parseInput('multiline', 'a\nb'), 'a\nb');
  assert.equal(parseInput('text', 'a\n b'), 'a b');
  assert.equal(parseInput('words', '  '), undefined);
  assert.equal(parseInput('number', 'x'), undefined);
  const item = newItemOf({
    title: 'name',
    properties: [
      { key: 'name', type: 'text' },
      { key: 'body', type: 'multiline' },
      { key: 'images', type: 'images' },
      { key: 'kind', type: 'choice', required: true, options: ['a', 'b'] },
    ],
  });
  assert.deepEqual([item.body, item.images, item.kind], ['', [], 'a']);
});

test('property types: rich is stored as rich, uses rich control, and blanks to []', () => {
  assert.equal(storedAs('rich'), 'rich');
  assert.equal(controlOf('rich'), 'rich');
  assert.deepEqual(blankOf('rich'), []);
  assert.notEqual(blankOf('rich'), blankOf('rich'));
  const item = newItemOf({
    title: 'title',
    properties: [
      { key: 'title', type: 'text' },
      { key: 'body', type: 'rich' },
    ],
  });
  assert.deepEqual(item.body, []);
});
