import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { buildImages } from '../../src/cli/images.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

async function site(names) {
  const root = tempDir('manifest-');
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

test('buildImages copies SVGs unchanged (including subfolders), records intrinsic dimensions, and keeps raster WebP variants', async () => {
  const root = await site(['photo.png']);
  const withSize = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80"><rect width="240" height="80"/></svg>';
  const withViewBox = '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 320 96"><path d="M0 0"/></svg>';
  const bare = '<svg xmlns="http://www.w3.org/2000/svg"><circle cx="10" cy="10" r="10"/></svg>';

  fs.mkdirSync(path.join(root, 'media/logos'), { recursive: true });
  fs.writeFileSync(path.join(root, 'media/logo-sized.svg'), withSize);
  fs.writeFileSync(path.join(root, 'media/logos/logo-viewbox.svg'), withViewBox);
  fs.writeFileSync(path.join(root, 'media/logos/logo-bare.svg'), bare);

  await buildImages(root);

  assert.equal(fs.readFileSync(path.join(root, 'public/media/logo-sized.svg'), 'utf8'), withSize);
  assert.equal(
    fs.readFileSync(path.join(root, 'public/media/logos/logo-viewbox.svg'), 'utf8'),
    withViewBox,
  );
  assert.equal(fs.readFileSync(path.join(root, 'public/media/logos/logo-bare.svg'), 'utf8'), bare);
  assert.equal(fs.existsSync(path.join(root, 'public/media/logo-sized-480.webp')), false);

  const manifest = JSON.parse(fs.readFileSync(path.join(root, '.generated/media.json'), 'utf8'));
  assert.equal(manifest['logo-sized.svg'].src, '/media/logo-sized.svg');
  assert.deepEqual(manifest['logo-sized.svg'].srcset, []);
  assert.equal(manifest['logo-sized.svg'].width, 240);
  assert.equal(manifest['logo-sized.svg'].height, 80);

  assert.equal(manifest['logos/logo-viewbox.svg'].src, '/media/logos/logo-viewbox.svg');
  assert.deepEqual(manifest['logos/logo-viewbox.svg'].srcset, []);
  assert.equal(manifest['logos/logo-viewbox.svg'].width, 320);
  assert.equal(manifest['logos/logo-viewbox.svg'].height, 96);

  assert.equal(manifest['logos/logo-bare.svg'].src, '/media/logos/logo-bare.svg');
  assert.deepEqual(manifest['logos/logo-bare.svg'].srcset, []);
  assert.equal(manifest['logos/logo-bare.svg'].width, 0);
  assert.equal(manifest['logos/logo-bare.svg'].height, 0);

  assert.equal(manifest['photo.png'].pipeline, 'sharp');
  assert.match(manifest['photo.png'].src, /\.webp$/);
  assert.ok(manifest['photo.png'].srcset.length >= 1);

  fs.rmSync(path.join(root, 'public/media/logo-sized.svg'));
  const rebuilt = await buildImages(root);
  assert.equal(rebuilt.built, 1);
  assert.equal(fs.readFileSync(path.join(root, 'public/media/logo-sized.svg'), 'utf8'), withSize);
});
