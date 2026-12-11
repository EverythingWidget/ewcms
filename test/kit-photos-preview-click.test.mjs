// #35: the mockup kit's fake photos (sandbox/kit/assets, opt-in with EWCMS_KIT_PHOTOS=1 in the
// dev server) and editor:shot's clicks inside the preview iframe (--preview-click /
// --preview-dblclick).
import { afterAll, beforeAll, setDefaultTimeout, test } from 'bun:test';

setDefaultTimeout(120000);
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { KIT_PHOTOS, kitPhotoFor } from '../sandbox/kit/photos.js';
import { parseArgs } from '../scripts/editor-shot.mjs';
import { clickInPreview, openShot, previewSelector, waitReady } from '../scripts/shot.mjs';
import { SITE_B } from './fixtures/index.mjs';
import { ownViteCache } from './helpers/vite-cache.mjs';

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

// The dev server on the fixture site, with and without the kit photos.
async function devServer(kitPhotos) {
  const { createServer } = await import('vite');
  const { siteConfig } = await import('../vite.js');
  const before = process.env.EWCMS_KIT_PHOTOS;
  if (kitPhotos) process.env.EWCMS_KIT_PHOTOS = '1';
  else delete process.env.EWCMS_KIT_PHOTOS;
  try {
    const server = await createServer({
      ...(await siteConfig({ root: SITE_B })),
      configFile: false,
      cacheDir: ownViteCache(),
      logLevel: 'error',
      server: { port: 0, host: '127.0.0.1' },
    });
    await server.listen();
    return server;
  } finally {
    if (before === undefined) delete process.env.EWCMS_KIT_PHOTOS;
    else process.env.EWCMS_KIT_PHOTOS = before;
  }
}

const manifest = JSON.parse(fs.readFileSync(path.join(SITE_B, '.generated/media.json'), 'utf8'));
const urlOf = (key, w) => manifest[key].srcset.find((s) => s.w === w).url;

test('with EWCMS_KIT_PHOTOS=1 a missing /media/ size is the kit photo of its shape; without it, 404', async () => {
  const portrait = urlOf('people/daan-okafor/01.jpg', 480); // 1280×1600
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

let server;
let base;
beforeAll(async () => {
  server = await devServer(false);
  base = `http://127.0.0.1:${server.httpServer.address().port}`;
});
afterAll(async () => {
  await server?.close();
});

test('editor:shot --preview-click selects a widget in the preview; --preview-dblclick opens its popup', async () => {
  const shot = await openShot({ width: 1440, height: 900 });
  try {
    const page = shot.page;
    await page.goto(`${base}/?edit`, { waitUntil: 'commit' });
    assert.equal((await waitReady(page)).state, 'ok');
    await page.click('[data-edit-toggle]'); // Edit mode: preview clicks select
    await waitReady(page);
    const frame = page.frames().find((f) => f !== page.mainFrame());
    const widget = await frame.evaluate(
      () => globalThis.document.querySelector('[data-widget]').dataset.widget,
    );
    const selected = () =>
      frame.evaluate(() => {
        const box = globalThis.document
          .getElementById('__ed-layout')
          ?.shadowRoot?.querySelector('.box.sel');
        return !!box && !box.hidden;
      });
    const popups = () => page.locator('.settings-popup').count();

    await clickInPreview(page, widget);
    // the selection box is drawn a moment after the click
    await frame.waitForFunction(() => {
      const box = globalThis.document
        .getElementById('__ed-layout')
        ?.shadowRoot?.querySelector('.box.sel');
      return !!box && !box.hidden;
    });
    assert.equal(await selected(), true, 'the widget is selected in the preview');
    assert.equal(await popups(), 0, 'a single click does not open the popup');

    await clickInPreview(page, widget, { double: true });
    await page.locator('.settings-popup').first().waitFor();
    assert.equal(await popups(), 1, 'a double-click opens the widget popup');
  } finally {
    await shot.close();
  }
});
