// #60: picking images took extra steps. "Add from images" in Sources makes one item per picked
// image, in the order picked, each with that image.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { itemsFromImages, imagePropertyOf } from '../src/editor/svelte/sources/source-items.js';

const TOPICS = {
  title: 'title',
  properties: [
    { key: 'title', label: 'Title', type: 'text' },
    { key: 'image', label: 'Image', type: 'image' },
  ],
};

test('several picked images: one new item each, in the order picked, each with its image', () => {
  const before = [{ id: 'people', title: 'People' }];
  const out = itemsFromImages(before, TOPICS, ['b.jpg', 'a.jpg', 'c.jpg']);
  assert.equal(out.length, 4);
  assert.equal(out[0], before[0]);
  assert.deepEqual(
    out.slice(1).map((it) => it.image),
    ['b.jpg', 'a.jpg', 'c.jpg'],
  );
  // each new item has its own id
  assert.equal(new Set(out.map((it) => it.id)).size, 4);
});

test('the image goes in the first image property; a source without one gets items with no image', () => {
  const people = {
    title: 'title',
    properties: [
      { key: 'images', type: 'images' },
      { key: 'cover', type: 'image' },
    ],
  };
  assert.equal(imagePropertyOf(people), 'cover');
  assert.equal(itemsFromImages([], people, ['x.jpg'])[0].cover, 'x.jpg');
  const text = { title: 'title', properties: [{ key: 'title', type: 'text' }] };
  assert.equal(imagePropertyOf(text), '');
  const [only] = itemsFromImages([], text, ['x.jpg']);
  assert.ok(only.id);
  assert.equal('image' in only, false);
});
