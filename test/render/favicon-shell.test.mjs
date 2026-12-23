import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { faviconTag, fill } from '../../src/cli/vite-plugin-static-site.mjs';
import { checkLinks } from '../../src/cli/check-links.mjs';
import { checkContent } from '../../src/render/check/validate.js';
import { tempDir } from '../helpers/temp-dir.mjs';

const SHELL = fs.readFileSync(fileURLToPath(new URL('../../src/render/shell/index.html', import.meta.url)), 'utf8');

const renderShell = (publicDir, favicon = '') =>
  fill(
    SHELL,
    { head: '', body: '<main></main>', lang: 'en', favicon, themeColor: '', scheme: '' },
    {},
    { publicDir },
  );

test('HTML shell uses favicon.svg when public/favicon.svg exists', () => {
  const dir = tempDir('favicon-svg-');
  fs.writeFileSync(path.join(dir, 'favicon.svg'), '<svg/>');
  fs.writeFileSync(path.join(dir, 'favicon.ico'), '');
  const html = renderShell(dir);
  assert.match(html, /<link rel="icon" href="\/favicon\.svg" type="image\/svg\+xml" \/>/);
  assert.doesNotMatch(html, /favicon\.ico/);
});

test('HTML shell uses favicon.ico when only public/favicon.ico exists and passes checkLinks', () => {
  const dir = tempDir('favicon-ico-');
  const pub = path.join(dir, 'public');
  const dist = path.join(dir, 'dist');
  fs.mkdirSync(pub, { recursive: true });
  fs.mkdirSync(dist, { recursive: true });
  fs.writeFileSync(path.join(pub, 'favicon.ico'), '');
  fs.writeFileSync(path.join(dist, 'favicon.ico'), '');
  const html = renderShell(pub);
  assert.match(html, /<link rel="icon" href="\/favicon\.ico" \/>/);
  assert.doesNotMatch(html, /favicon\.svg/);
  fs.writeFileSync(path.join(dist, 'index.html'), html);
  assert.deepEqual(checkLinks(dist).broken, []);
});

test('HTML shell omits favicon link when neither favicon.svg nor favicon.ico exists', () => {
  const dir = tempDir('favicon-none-');
  const pub = path.join(dir, 'public');
  const dist = path.join(dir, 'dist');
  fs.mkdirSync(pub, { recursive: true });
  fs.mkdirSync(dist, { recursive: true });
  const html = renderShell(pub);
  assert.doesNotMatch(html, /rel="icon"/);
  assert.doesNotMatch(html, /favicon\.svg/);
  fs.writeFileSync(path.join(dist, 'index.html'), html);
  assert.deepEqual(checkLinks(dist).broken, []);
});

test('site.favicon overrides auto-detection and is validated in site.json', () => {
  const dir = tempDir('favicon-custom-');
  assert.equal(
    faviconTag(dir, '/icons/mark.png'),
    '<link rel="icon" href="/icons/mark.png" type="image/png" />',
  );
  assert.match(
    renderShell(dir, '/icons/mark.webp'),
    /<link rel="icon" href="\/icons\/mark\.webp" type="image\/webp" \/>/,
  );
  assert.deepEqual(
    checkContent('site.json', {
      version: 1,
      name: 'S',
      url: 'https://example.com',
      favicon: '/favicon.ico',
    }),
    [],
  );
  assert.ok(
    checkContent('site.json', {
      version: 1,
      name: 'S',
      url: 'https://example.com',
      favicon: 'javascript:alert(1)',
    }).some((m) => /"favicon":/.test(m)),
  );
});
