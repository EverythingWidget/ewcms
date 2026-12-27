import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paramPage } from '../helpers/test-layout.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {
  checkItems,
  checkSchema,
  checkSources,
  inferSchema,
  newItemOf,
  schemaOf,
} from '../../src/render/content/schemas.js';
import { buildRoutes } from '../../src/render/content/routes.js';
import { contentFromFiles, isContentFile, schemaIdOf, sourceIdOf } from '../../src/render/content/files.js';
import { checkContent } from '../../src/render/check/validate.js';
import { save } from '../../src/editor/server/local-data-layer.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';
import { routed } from '../helpers/routed.mjs';

const PEOPLE = {
  version: 1,
  label: 'People',
  title: 'name',
  properties: [
    { key: 'name', label: 'Name', type: 'text', required: true },
    { key: 'year', label: 'Year', type: 'number', width: 'half' },
    { key: 'kind', label: 'Kind', type: 'choice', options: ['model', 'band'] },
    { key: 'url', label: 'Link', type: 'link' },
    { key: 'shot', label: 'Shot on', type: 'date' },
    { key: 'image', label: 'Image', type: 'image' },
    { key: 'images', label: 'Images', type: 'images' },
    { key: 'placeholder', label: 'Placeholder', type: 'boolean' },
  ],
};

test('schema files: their own name, not a source; checked as a schema', () => {
  assert.equal(isContentFile('sources/people.schema.json'), true);
  assert.equal(sourceIdOf('sources/people.schema.json'), null);
  assert.equal(schemaIdOf('sources/people.schema.json'), 'people');
  assert.equal(isContentFile('sources/people.x.json'), false);
  const c = contentFromFiles({
    'sources/people.json': { version: 1, items: [] },
    'sources/people.schema.json': PEOPLE,
  });
  assert.deepEqual(Object.keys(c.sources), ['people']);
  assert.equal(c.schemas.people, PEOPLE);
  assert.deepEqual(checkContent('sources/people.schema.json', PEOPLE), []);
  assert.deepEqual(
    checkContent('sources/people.schema.json', { version: 1, title: 'x', properties: [{}] }),
    [
      'property 1: needs a "key"',
      'property 1: "type" must be one of text, multiline, rich, section, number, image, images, link, choice, boolean, date',
      '"title" must be the key of one of its properties',
    ],
  );
  assert.deepEqual(
    checkSchema({
      title: 'a',
      properties: [
        { key: 'a', type: 'choice' },
        { key: 'a', type: 'text', width: 'wide' },
      ],
    }),
    [
      'property 1 ("a"): a choice needs "options", a list of values',
      'property 2 ("a"): another property has this key',
      'property 2 ("a"): "width" can only be "half"',
    ],
  );
});

test('inferSchema: one type per property from all items, and the title', () => {
  const s = inferSchema('people', [
    { name: 'Ann', year: 2024, bio: 'Short', cover: 'people/a/01.jpg', on: true },
    {
      name: 'Bob',
      year: 2025,
      bio: 'Two\nlines',
      cover: '',
      on: false,
      images: ['people/b/01.jpg'],
      credit: { name: 'x' },
      mixed: 1,
    },
    { name: 'A name that is much longer than short', mixed: 'one' },
  ]);
  assert.equal(s.label, 'People');
  assert.equal(s.title, 'name');
  assert.equal(s.slug, undefined);
  const type = Object.fromEntries(s.properties.map((f) => [f.key, [f.type, f.width]]));
  assert.deepEqual(type, {
    name: ['text', undefined],
    year: ['number', 'half'],
    bio: ['multiline', undefined],
    cover: ['image', undefined],
    on: ['boolean', undefined],
    images: ['images', undefined],
  });
  assert.equal(inferSchema('projects', [{ title: 'T' }]).title, 'title');
  assert.equal(inferSchema('x', [{ label: 'L' }]).title, 'label');
});

test('checkItems: required, types, choices, links, dates, images, ids', () => {
  const imageExists = (k) => k === 'ok.jpg';
  const items = [
    {
      id: 'ann',
      name: 'Ann',
      year: '2024',
      kind: 'other',
      url: { href: 'javascript:alert(1)' },
      shot: '1/2/2024',
      image: 'missing.jpg',
      images: ['ok.jpg', 'gone.jpg'],
      placeholder: 'yes',
    },
    { id: 'ann', name: '' },
    {
      id: 'Bad Id',
      name: 'C',
      url: { href: 'https://x.y/' },
      image: 'https://cdn/x.jpg',
      shot: '2024-02-01',
    },
  ];
  assert.deepEqual(checkItems(items, PEOPLE, { imageExists }), [
    'item 1 (Ann): "Year" must be a number',
    'item 1 (Ann): "Kind" must be one of model, band',
    'item 1 (Ann): "Link" a link must be a web address (https://…), mailto:, tel:, a path (/about/) or #anchor',
    'item 1 (Ann): "Shot on" must be a date (YYYY-MM-DD)',
    'item 1 (Ann): "Image" "missing.jpg" is not an image in media/ or content/images.json',
    'item 1 (Ann): "Images" image 2 "gone.jpg" is not an image in media/ or content/images.json',
    'item 1 (Ann): "Placeholder" must be true or false',
    'item 2: another item has the id "ann"',
    'item 2: "Name" is required',
    'item 3 (C): "id" must be lowercase words with dashes ("noor-vermeer")',
  ]);
  const a = { id: 'aaaa', name: 'A', images: ['a.jpg'], cover: 'b.jpg' };
  assert.deepEqual(checkItems([a, { ...a, cover: 'a.jpg' }, { name: 'C' }], PEOPLE), [
    'item 1 (A): "cover" must be one of its images ("b.jpg" isn\'t)',
    'item 2 (A): another item has the id "aaaa"',
    'item 3 (C): "id" must be lowercase words with dashes ("noor-vermeer")',
  ]);
  assert.deepEqual(checkItems([{ id: 'a', name: 'A', image: 'x.jpg' }], PEOPLE), []);
});

test('checkSources: every source, with its schema or inferred; images from media and images.json', () => {
  const content = {
    ...contentFromFiles({
      'sources/people.json': {
        version: 1,
        items: [{ id: 'a', name: 'A', image: 'people/a.jpg' }],
      },
      'sources/people.schema.json': PEOPLE,
      'sources/places.json': {
        version: 1,
        items: [{ id: 'itm-pppp', name: 'P', images: ['places/p.jpg'], cover: 'places/p.jpg' }],
      },
      'images.json': { version: 1, images: { 'places/p.jpg': { srcset: [] } } },
    }),
    media: {},
  };
  assert.deepEqual(checkSources(content), [
    'content/en/sources/people.json: item 1 (A): "Image" "people/a.jpg" is not an image in media/ or content/images.json',
  ]);
  content.media = { 'people/a.jpg': {} };
  assert.deepEqual(checkSources(content), []);
});

test('routes: an item page is its id; its name is the title from the schema', () => {
  const schema = {
    title: 'label',
    properties: [{ key: 'label', type: 'text' }],
  };
  const c = contentFromFiles({
    ...routed({ 'bands/[band]': paramPage('bands/[band]', 'bands', {}, { section: 'Bands' }) }),
    'lang/site.json': { name: 'Site', titleTemplate: '{page} | {site}' },
    'sources/bands.json': {
      version: 1,
      kind: 'page',
      id: 'pag-t033',

      items: [
        { id: 'the-xx', label: 'The xx', slug: 'ignored' },
        { id: 'big-thief', label: 'Big Thief', name: 'ignored' },
      ],
    },
    'sources/bands.schema.json': schema,
  });
  const r = buildRoutes(c).routes;
  assert.deepEqual(
    r.map((x) => [x.path, x.name]),
    [
      ['/bands/the-xx/', 'The xx'],
      ['/bands/big-thief/', 'Big Thief'],
    ],
  );
  assert.equal(r[0].title, 'The xx | Bands | Site');
  assert.equal(schemaOf({ sources: { x: [{ id: 's', name: 'N' }] } }, 'x').title, 'name');
});

test('newItemOf: its id made once from its title, every property empty', () => {
  const item = newItemOf(PEOPLE, [{ id: 'new-item-2' }]);
  assert.equal(item.id, 'new-item-3');
  assert.equal(Object.keys(item)[0], 'id');
  assert.equal(item.name, 'New item 3');
  assert.equal(item.year, new Date().getFullYear());
  assert.deepEqual(item.images, []);
  assert.equal(item.placeholder, false);
  assert.equal(item.kind, '');
  assert.equal(
    newItemOf({
      ...PEOPLE,
      properties: [{ key: 'k', type: 'choice', required: true, options: ['b'] }],
    }).k,
    'b',
  );
});

test('save: a source that breaks its schema is not written', () => {
  const root = tempDir('schemas-');
  const dir = path.join(root, 'content/en', 'sources');
  fs.mkdirSync(dir, { recursive: true });
  const people = [{ id: 'a', name: 'A', year: 2024 }];
  fs.writeFileSync(path.join(dir, 'people.json'), JSON.stringify({ version: 1, items: people }));
  fs.writeFileSync(path.join(dir, 'people.schema.json'), JSON.stringify(PEOPLE));
  const before = fs.readFileSync(path.join(dir, 'people.json'), 'utf8');

  let r = save(root, {
    'sources/people.json': {
      version: 1,
      items: [{ id: 'a', name: '', year: 2024 }],
    },
  });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /sources\/people\.json: item 1: "Name" is required/);
  r = save(root, {
    'sources/people.json': {
      version: 1,
      items: [{ id: 'a', name: 'A', image: 'nope.jpg' }],
    },
  });
  assert.match(r.body.error, /"nope\.jpg" is not an image/);
  const strict = {
    ...PEOPLE,
    properties: [...PEOPLE.properties, { key: 'role', type: 'text', required: true }],
  };
  r = save(root, { 'sources/people.schema.json': strict });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /"Role" is required/);
  assert.equal(fs.readFileSync(path.join(dir, 'people.json'), 'utf8'), before);

  r = save(root, {
    'sources/people.json': {
      version: 1,
      items: [{ id: 'a', name: 'Ann', year: 2025 }],
    },
  });
  assert.equal(r.status, 200);
});

test('editor: half fields pair with the next half; a lone half takes the row', async () => {
  const { pairedHalves, itemFields } = await import('../../src/editor/svelte/sources/source-items.js');
  const f = (edit, half) => ({ edit, half });
  const set = pairedHalves([
    f('a', true),
    f('b', true),
    f('c', true),
    f('d'),
    f('e', true),
    f('f', true),
  ]);
  assert.deepEqual([...set], ['a', 'b', 'e', 'f']);
  const fields = itemFields('sources/people.json', { images: ['x.jpg'] }, 0, PEOPLE);
  assert.deepEqual(
    fields.map((x) => [x.key, x.label, x.type, x.half]),
    [
      ['name', 'Name', 'text', false],
      ['year', 'Year', 'number', true],
      ['kind', 'Kind', 'select', false],
      ['url', 'Link', 'link', false],
      ['shot', 'Shot on', 'date', false],
      ['image', 'Image', 'image', false],
      ['images.0', 'Image 1', 'image', false],
      ['placeholder', 'Placeholder', 'boolean', false],
    ],
  );
  assert.equal(fields[6].edit, 'sources/people.json#/items/0/images/0');
});

test('rich property: checkItems accepts valid rich bodies and flags malformed ones', () => {
  const schema = {
    label: 'Posts',
    title: 'title',
    properties: [
      { key: 'title', label: 'Title', type: 'text', required: true },
      { key: 'body', label: 'Body', type: 'rich', required: true },
    ],
  };
  assert.deepEqual(
    checkItems(
      [
        {
          id: 'hello',
          title: 'Hello',
          body: [
            { style: 'heading', text: [{ t: 'Intro' }] },
            { style: 'paragraph', quote: true, text: [{ t: 'A quote', marks: ['i', 's'] }] },
            { style: 'paragraph', list: 'bullet', indent: 2, text: [{ t: 'Nested' }] },
          ],
        },
      ],
      schema,
      { own: true },
    ),
    [],
  );
  const bad = checkItems(
    [
      {
        id: 'bad-1',
        title: 'Bad 1',
        body: 'not a line array',
      },
      {
        id: 'bad-2',
        title: 'Bad 2',
        body: [
          { style: 'paragraph', indent: 1, text: [{ t: 'No list' }] },
          { style: 'paragraph', list: 'bullet', indent: 4, text: [{ t: 'Too deep' }] },
          { style: 'paragraph', list: 'bullet', quote: true, text: [{ t: 'Both' }] },
        ],
      },
      {
        id: 'bad-3',
        title: 'Bad 3',
        body: [{ style: 'paragraph', text: [] }],
      },
    ],
    schema,
    { own: true },
  );
  assert.ok(bad.some((m) => m.includes('bad-1') || m.includes('Bad 1')));
  assert.ok(bad.some((m) => m.includes('only allowed on a list line')));
  assert.ok(bad.some((m) => m.includes('whole number from 1 to 3')));
  assert.ok(bad.some((m) => m.includes('"quote" and "list" cannot be used together')));
  assert.ok(bad.some((m) => m.includes('Bad 3') && m.includes('required')));
});

test('inferSchema infers rich type from line-array values', () => {
  const s = inferSchema('posts', [
    { id: 'one', title: 'One', body: [{ style: 'paragraph', text: [{ t: 'Hi' }] }] },
  ]);
  assert.equal(s.properties.find((p) => p.key === 'body')?.type, 'rich');
});
