import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSchema, checkItems } from '../../src/render/content/schemas.js';
import { checkContent, sourceSectionProblems } from '../../src/render/check/validate.js';
import { contentFromFiles } from '../../src/render/content/files.js';

const SCHEMA = {
  version: 1,
  title: 'title',
  properties: [
    { key: 'title', label: 'Title', type: 'text', required: true },
    { key: 'body', label: 'Artikel', type: 'section' },
  ],
};

const section = (text, id = 'sec-post') => ({
  id,
  flow: 'stacked',
  widgets: [
    {
      id: 'wdg-intro',
      type: 'text',
      body: [{ style: 'paragraph', text: [{ t: text }] }],
      layout: { base: { col: 16, span: 88 } },
    },
  ],
});

test('the check accepts a source property with type section', () => {
  assert.deepEqual(checkSchema(SCHEMA), []);
  assert.deepEqual(checkContent('sources/posts.schema.json', SCHEMA), []);
});

test('the check accepts an item whose section property holds a section with widgets', () => {
  const items = [{ id: 'brush', title: 'Brush', body: section('Hello') }];
  assert.deepEqual(checkItems(items, SCHEMA), []);
  const content = contentFromFiles({
    'sources/posts.json': { version: 1, items },
    'sources/posts.schema.json': SCHEMA,
  });
  assert.deepEqual(sourceSectionProblems(content), []);
});

test('the check rejects an item whose section property is not a section', () => {
  const items = [{ id: 'brush', title: 'Brush', body: 'not a section' }];
  assert.match(checkItems(items, SCHEMA).join('\n'), /must be a section/);
  assert.match(
    checkItems([{ id: 'brush', title: 'Brush', body: { id: 'sec-post' } }], SCHEMA).join('\n'),
    /widgets list/,
  );
});

test('the check rejects a flow value other than stacked', () => {
  const page = {
    version: 1,
    kind: 'page',
    id: 'pag-home',
    sections: [{ id: 'sec-home', flow: 'free', widgets: [] }],
  };
  assert.match(checkContent('pages/pag-home.json', page).join('\n'), /"flow" must be "stacked"/);
  const items = [{ id: 'brush', title: 'Brush', body: { ...section('Hello'), flow: 'grid' } }];
  const content = contentFromFiles({
    'sources/posts.json': { version: 1, items },
    'sources/posts.schema.json': SCHEMA,
  });
  assert.match(sourceSectionProblems(content).join('\n'), /"flow" must be "stacked"/);
});
