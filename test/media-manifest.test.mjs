// The media manifest (.generated/media.json, src/cli/images.mjs buildImages): its photos come in
// one order, by path, however the file system or the runtime lists the folders; so the file does
// not change in git from one run (or one machine) to the next.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { buildImages } from '../src/cli/images.mjs';

async function site(names) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'manifest-'));
  const png = await sharp({
    create: { width: 8, height: 8, channels: 3, background: '#789' },
  })
    .png()
    .toBuffer();
  for (const n of names) {
    fs.mkdirSync(path.dirname(path.join(root, 'media', n)), { recursive: true });
    fs.writeFileSync(path.join(root, 'media', n), png);
  }
  return root;
}

const keys = (root) =>
  Object.keys(JSON.parse(fs.readFileSync(path.join(root, '.generated/media.json'), 'utf8')));

const NAMES = [
  'a.png',
  'zebra.png',
  'b/two.png',
  'a/z.png',
  'b/one.png',
  'Alpha.png',
  'a/b.png',
  'm.png',
];

test('the manifest lists the photos sorted by path, whatever order they were added in', async () => {
  const sorted = [...NAMES].sort();
  for (const order of [NAMES, [...NAMES].reverse()]) {
    const root = await site(order);
    await buildImages(root);
    assert.deepEqual(keys(root), sorted);
  }
});

test('a second build gives the same file, byte for byte', async () => {
  const root = await site(NAMES);
  await buildImages(root);
  const first = fs.readFileSync(path.join(root, '.generated/media.json'), 'utf8');
  await buildImages(root);
  assert.equal(fs.readFileSync(path.join(root, '.generated/media.json'), 'utf8'), first);
});
