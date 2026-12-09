import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paramPage } from '../scripts/test-layout.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {
  checkItems,
  checkSchema,
  checkSources,
  inferSchema,
  newItemOf,
  schemaOf,
} from '../src/render/schemas.js';
import { buildRoutes } from '../src/render/routes.js';
import { contentFromFiles, isContentFile, schemaIdOf, sourceIdOf } from '../src/render/files.js';
import { checkContent } from '../src/render/validate.js';
import { save } from '../src/editor/server/local-data-layer.mjs';
import { tempDir } from './helpers/temp-dir.mjs';
import { routed } from './helpers/routed.mjs';

const PEOPLE = {
  version: 1,
  label: 'People',
  title: 'name',
  slug: 'slug',
  properties: [
    { key: 'slug', label: 'Slug', type: 'text', required: true },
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
      'property 1: "type" must be one of text, multiline, number, image, images, link, choice, boolean, date',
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

test('inferSchema: one type per property from all items, title and slug', () => {
  const s = inferSchema('people', [
    { slug: 'a', name: 'Ann', year: 2024, bio: 'Short', cover: 'people/a/01.jpg', on: true },
    {
      slug: 'b',
      name: 'Bob',
      year: 2025,
      bio: 'Two\nlines',
      cover: '',
      on: false,
      images: ['people/b/01.jpg'],
      credit: { name: 'x' },
      mixed: 1,
    },
    { slug: 'c', name: 'A name that is much longer than short', mixed: 'one' },
  ]);
  assert.equal(s.label, 'People');
  assert.equal(s.title, 'name');
  assert.equal(s.slug, 'slug');
  const type = Object.fromEntries(s.properties.map((f) => [f.key, [f.type, f.width]]));
  assert.deepEqual(type, {
    slug: ['text', 'half'],
    name: ['text', undefined], // one of them is longer than 24 characters
    year: ['number', 'half'],
    bio: ['multiline', undefined], // a line break somewhere
    cover: ['image', undefined],
    on: ['boolean', undefined],
    images: ['images', undefined],
  }); // credit (an object) and mixed (number and text) are left out
  assert.equal(inferSchema('projects', [{ title: 'T' }]).title, 'title');
  assert.equal(inferSchema('x', [{ label: 'L' }]).title, 'label');
  assert.equal(inferSchema('x', [{ label: 'L' }]).slug, '');
});

test('checkItems: required, types, choices, links, dates, images, slugs', () => {
  const imageExists = (k) => k === 'ok.jpg';
  const items = [
    {
      id: 'itm-t001',
      slug: 'ann',
      name: 'Ann',
      year: '2024',
      kind: 'other',
      url: { href: 'javascript:alert(1)' },
      shot: '1/2/2024',
      image: 'missing.jpg',
      images: ['ok.jpg', 'gone.jpg'],
      placeholder: 'yes',
    },
    { id: 'itm-t002', slug: 'ann', name: '' },
    {
      id: 'itm-t003',
      slug: 'Bad Slug',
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
    'item 2: "Name" is required',
    'item 2: another item has the slug "ann"',
    'item 3 (C): slug "Bad Slug" must be lowercase words with dashes',
  ]);
  // an id each, unique; a cover is one of its own images
  const a = { id: 'itm-aaaa', slug: 'a', name: 'A', images: ['a.jpg'], cover: 'b.jpg' };
  assert.deepEqual(
    checkItems([a, { ...a, slug: 'b', cover: 'a.jpg' }, { slug: 'c', name: 'C' }], PEOPLE),
    [
      'item 1 (A): "cover" must be one of its images ("b.jpg" isn\'t)',
      'item 2 (A): another item has the id "itm-aaaa"',
      'item 3 (C): "id" must be an item id ("itm-k3x9")',
    ],
  );
  // without imageExists, images are not looked up
  assert.deepEqual(
    checkItems([{ id: 'itm-t004', slug: 'a', name: 'A', image: 'x.jpg' }], PEOPLE),
    [],
  );
});

test('checkSources: every source, with its schema or inferred; images from media and images.json', () => {
  const content = {
    ...contentFromFiles({
      'sources/people.json': {
        version: 1,
        items: [{ id: 'itm-t005', slug: 'a', name: 'A', image: 'people/a.jpg' }],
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

test('routes: slug and title from the schema', () => {
  const schema = {
    title: 'label',
    slug: 'handle',
    properties: [
      { key: 'handle', type: 'text' },
      { key: 'label', type: 'text' },
    ],
  };
  const c = contentFromFiles({
    ...routed({ 'bands/[band]': paramPage('bands/[band]', 'bands', {}, { section: 'Bands' }) }),
    'site.json': { name: 'Site', titleTemplate: '{page} | {site}' },
    'sources/bands.json': {
      version: 1,
      kind: 'page',
      id: 'pag-t033',

      items: [
        { handle: 'the-xx', label: 'The xx', slug: 'ignored' },
        { label: 'Big Thief', name: 'ignored' },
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
  // no schema file: inferred (slug, name)
  assert.equal(
    schemaOf({ sources: { x: [{ id: 'itm-t006', slug: 's', name: 'N' }] } }, 'x').title,
    'name',
  );
});

test('newItemOf: a new id, every property empty, a unique slug and title', () => {
  const item = newItemOf(PEOPLE, [{ slug: 'new-item-2' }]);
  assert.equal(item.slug, 'new-item-3');
  assert.match(item.id, /^itm-[a-z0-9]{4}$/);
  assert.equal(Object.keys(item)[0], 'id');
  assert.equal(item.name, 'New item 3');
  assert.equal(item.year, new Date().getFullYear());
  assert.deepEqual(item.images, []);
  assert.equal(item.placeholder, false);
  assert.equal(item.kind, ''); // not required: no choice made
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
  const people = [{ id: 'itm-t007', slug: 'a', name: 'A', year: 2024 }];
  fs.writeFileSync(path.join(dir, 'people.json'), JSON.stringify({ version: 1, items: people }));
  fs.writeFileSync(path.join(dir, 'people.schema.json'), JSON.stringify(PEOPLE));
  const before = fs.readFileSync(path.join(dir, 'people.json'), 'utf8');

  let r = save(root, {
    'sources/people.json': {
      version: 1,
      items: [{ id: 'itm-t008', slug: 'a', name: '', year: 2024 }],
    },
  });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /sources\/people\.json: item 1: "Name" is required/);
  r = save(root, {
    'sources/people.json': {
      version: 1,
      items: [{ id: 'itm-t009', slug: 'a', name: 'A', image: 'nope.jpg' }],
    },
  });
  assert.match(r.body.error, /"nope\.jpg" is not an image/);
  // a new schema is checked against the saved items too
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
      items: [{ id: 'itm-t010', slug: 'a', name: 'Ann', year: 2025 }],
    },
  });
  assert.equal(r.status, 200);
});

test('editor: half fields pair with the next half; a lone half takes the row', async () => {
  const { pairedHalves, itemFields } = await import('../src/editor/svelte/source-items.js');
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
  // fields from the schema: no slug (its own input), an image per images item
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
