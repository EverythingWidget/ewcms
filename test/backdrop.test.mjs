import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backdropOf, checkBackdrop, renderBackdrop } from '../src/render/backdrop.js';
import { checkContent } from '../src/render/validate.js';
import { omitDefaults, storedDefaults } from '../src/render/defaults.js';

const FILE = 'pages/pag-home.json';
const page = (backdrop) => ({ version: 1, kind: 'page', id: 'pag-t001', sections: [], backdrop });
const P = ['a/1.jpg', 'a/2.jpg', 'a/3.jpg'];

test('a valid backdrop passes; bad values are named', () => {
  assert.deepEqual(checkContent(FILE, page({ images: P })), []);
  assert.deepEqual(
    checkContent(FILE, page({ images: P, effect: 'fade', through: 'none', scrub: true })),
    [],
  );
  assert.deepEqual(checkBackdrop('x'), [
    '"backdrop" must be an object { images, effect, ... }',
  ]);
  const out = checkBackdrop({
    images: ['a.jpg', ''],
    effect: 'slide',
    direction: 'up',
    parallax: 'yes',
    color: 1,
  });
  assert.ok(out.some((p) => p.includes('"images"')));
  assert.ok(out.some((p) => p.includes('"effect" must be scroll or fade')));
  assert.ok(out.some((p) => p.includes('"direction" must be vertical or horizontal')));
  assert.ok(out.some((p) => p.includes('"parallax" must be true or false')));
  assert.ok(out.some((p) => p.includes('"color" is not a backdrop setting')));
});

test("an effect's options belong to it", () => {
  assert.deepEqual(checkBackdrop({ images: P, direction: 'horizontal' }), []);
  assert.deepEqual(checkBackdrop({ images: P, effect: 'fade', direction: 'horizontal' }), [
    'backdrop: "direction" is only for the scroll effect',
  ]);
  assert.deepEqual(checkBackdrop({ images: P, scrub: true }), [
    'backdrop: "scrub" is only for the fade effect',
  ]);
});

test('save leaves out defaults, the other effect, and an empty backdrop', () => {
  const full = {
    images: P,
    effect: 'scroll',
    direction: 'vertical',
    through: 'black',
    parallax: false,
    scrub: true,
    enabled: true,
  };
  assert.deepEqual(omitDefaults(FILE, page(full)).backdrop, { images: P });
  assert.deepEqual(
    omitDefaults(FILE, page({ ...full, effect: 'fade', direction: 'horizontal' })).backdrop,
    { images: P, effect: 'fade', scrub: true },
  );
  assert.equal(omitDefaults(FILE, page({ images: [], effect: 'fade' })).backdrop, undefined);
  assert.deepEqual(storedDefaults(FILE, page({ images: P, effect: 'scroll' })), [
    'backdrop: "effect" is the default ("scroll"): leave it out',
  ]);
});

test('backdropOf fills in defaults; off or without images: none', () => {
  assert.deepEqual(backdropOf({ images: P }), {
    images: P,
    effect: 'scroll',
    direction: 'vertical',
    through: 'black',
    parallax: false,
    scrub: false,
    shade: 0.45,
    enabled: true,
  });
  assert.equal(backdropOf({ images: P, enabled: false }), null);
  assert.equal(backdropOf({ images: [] }), null);
  assert.equal(backdropOf(undefined), null);
});

test('renderBackdrop: a fixed layer with its images and settings', () => {
  const ctx = { site: {}, media: {}, images: {} };
  assert.equal(renderBackdrop(ctx, undefined), '');
  const out = renderBackdrop(ctx, { images: P, effect: 'fade', through: 'none' });
  assert.match(out, /class="backdrop backdrop--fade"/);
  assert.match(out, /<\/div>\s*<div class="backdrop__shade"[^>]*><\/div>\s*<\/div>$/); // over the track
  assert.doesNotMatch(out, /data-portal/); // its own layer #backdrop, not the portal
  assert.match(out, /--n:3/);
  assert.equal(out.match(/<img/g).length, 3);
  assert.match(out, /fetchpriority="high"/);
  assert.equal(out.match(/loading="lazy"/g).length, 1);
  const opts = JSON.parse(out.match(/data-backdrop="([^"]*)"/)[1].replace(/&quot;/g, '"'));
  assert.deepEqual(opts, { effect: 'fade', through: 'none', parallax: false, scrub: false });
  assert.match(
    renderBackdrop(ctx, { images: P, direction: 'horizontal' }),
    /backdrop--scroll backdrop--horizontal/,
  );
  assert.match(renderBackdrop(ctx, { images: P, effect: 'fade' }), /backdrop--black/);
});

test('layers: the ground, the backdrop, the view, the portal, the curtain (in this order)', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../src/render/shell/layout.js', import.meta.url), 'utf8');
  const at = [
    'class="ground"',
    'id="backdrop"',
    'data-router-view',
    'id="portal"',
    'class="curtain"',
  ].map((s) => src.indexOf(s));
  assert.ok(
    at.every((i, k) => i > 0 && (k === 0 || i > at[k - 1])),
    String(at),
  );
});

test('shade: a number from 0 to 0.8, 0.45 left out on save, on the shade element', () => {
  const ctx = { site: {}, media: {}, images: {} };
  assert.deepEqual(checkBackdrop({ images: P, shade: 0.2 }), []);
  for (const shade of [-0.1, 0.9, '0.3'])
    assert.ok(checkBackdrop({ images: P, shade }).some((p) => p.includes('"shade"')));
  assert.deepEqual(omitDefaults(FILE, page({ images: P, shade: 0.45 })).backdrop, { images: P });
  assert.deepEqual(omitDefaults(FILE, page({ images: P, shade: 0 })).backdrop, {
    images: P,
    shade: 0,
  });
  assert.match(renderBackdrop(ctx, { images: P }), /backdrop__shade" style="opacity:0.45"/);
  assert.match(renderBackdrop(ctx, { images: P, shade: 0.2 }), /style="opacity:0.2"/);
});
