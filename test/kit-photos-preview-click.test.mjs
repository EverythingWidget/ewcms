// #35: the mockup kit's fake photos (sandbox/kit/assets, opt-in with EWCMS_KIT_PHOTOS=1 in the
// dev server) and the --preview-click step parser of editor:shot.
import { setDefaultTimeout, test } from 'bun:test';

setDefaultTimeout(120000);
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { KIT_PHOTOS, kitPhotoFor } from '../sandbox/kit/photos.js';
import { parseArgs } from '../scripts/editor-shot.mjs';
import { previewSelector } from '../scripts/shot.mjs';
import { SITE_B } from './fixtures/index.mjs';
import { devServer } from './helpers/dev-server.mjs';
import { browserFile } from './helpers/browser-server.mjs';

test('each kit photo is a small webp of its shape', async () => {
  const sharp = (await import('sharp')).default;
  const shapes = {};
  for (const [name, photo] of Object.entries(KIT_PHOTOS)) {
    const meta = await sharp(photo.file).metadata();
    assert.equal(meta.format, 'webp', name);
    assert.ok(fs.statSync(photo.file).size < 5 * 1024, `${name} is a few KB`);
    shapes[name] = meta.width / meta.height;
  }
  assert.ok(shapes.portrait < 0.9 && shapes.square === 1 && shapes.landscape > 1.2);
});

test('an image gets the kit photo of the nearest shape', () => {
  const name = (w, h) => path.basename(kitPhotoFor(w, h));
  assert.equal(name(1280, 1600), 'portrait.webp');
  assert.equal(name(1000, 1000), 'square.webp');
  assert.equal(name(1600, 1067), 'landscape.webp');
});

test('the preview-click steps parse in order with the other steps', () => {
  const { steps } = parseArgs([
    'http://localhost:5173/?edit',
    '--click',
    '[data-edit-toggle]',
    '--preview-click',
    'wdg-ab7l',
    '--preview-dblclick',
    '[data-widget="wdg-x"]',
  ]);
  assert.deepEqual(steps, [
    { click: '[data-edit-toggle]' },
    { previewClick: 'wdg-ab7l' },
    { previewClick: '[data-widget="wdg-x"]', double: true },
  ]);
  assert.equal(previewSelector('wdg-ab7l'), '[data-widget="wdg-ab7l"]');
  assert.equal(previewSelector('sec-1234'), '[data-sec="sec-1234"]');
  assert.equal(previewSelector('img.hero'), 'img.hero');
});

const manifest = JSON.parse(fs.readFileSync(path.join(SITE_B, '.generated/media.json'), 'utf8'));
const urlOf = (key, w) => manifest[key].srcset.find((s) => s.w === w).url;

test('with EWCMS_KIT_PHOTOS=1 a missing /media/ size is the kit photo of its shape; without it, 404', async () => {
  const portrait = urlOf('people/daan-okafor/01.jpg', 480); // 1280×1600
  await browserFile(); // one browser test file's dev servers at a time (#88)
  const landscape = urlOf('about/x100v.jpg', 480); // 1600×1067
  const on = await devServer(true);
  try {
    const base = `http://127.0.0.1:${on.httpServer.address().port}`;
    for (const [url, shape] of [
      [portrait, 'portrait'],
      [landscape, 'landscape'],
    ]) {
      const res = await fetch(base + url);
      assert.equal(res.status, 200, url);
      assert.equal(res.headers.get('content-type'), 'image/webp');
      assert.deepEqual(
        Buffer.from(await res.arrayBuffer()),
        fs.readFileSync(KIT_PHOTOS[shape].file),
        `${url} → ${shape}`,
      );
    }
    assert.equal((await fetch(`${base}/media/not-in-the-manifest.webp`)).status, 404);
  } finally {
    await on.close();
  }
  const off = await devServer(false);
  try {
    const base = `http://127.0.0.1:${off.httpServer.address().port}`;
    assert.equal((await fetch(base + portrait)).status, 404);
  } finally {
    await off.close();
  }
});
