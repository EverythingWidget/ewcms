import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as sass from 'sass';
import { parseHTML } from 'linkedom';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const stylesDir = path.join(root, 'src', 'editor', 'styles');
const fontsDir = path.join(stylesDir, 'fonts');

test('editor font-face url() paths in _fonts.scss resolve to files in src/editor/styles/fonts', () => {
  const { css } = sass.compile(path.join(stylesDir, '_fonts.scss'));
  const urls = [...css.matchAll(/url\((['"]?)([^'")]+)\1\)/g)].map((match) => match[2]);
  assert.equal(urls.length, 5);
  for (const urlPath of urls) {
    const resolved = path.resolve(stylesDir, urlPath);
    assert.equal(path.dirname(resolved), fontsDir);
    assert.equal(existsSync(resolved), true, `Missing font file: ${urlPath}`);
  }
});

test('editor index.html font preload paths point to existing files in src/editor/styles/fonts', () => {
  const html = readFileSync(path.join(root, 'src', 'editor', 'index.html'), 'utf8');
  const { document } = parseHTML(html);
  const preloads = [...document.querySelectorAll('link[rel="preload"][as="font"]')];
  assert.equal(preloads.length, 2);
  for (const link of preloads) {
    const href = link.getAttribute('href') ?? '';
    assert.equal(href.startsWith('%EWCMS%/'), true);
    const resolved = path.resolve(root, href.slice('%EWCMS%/'.length));
    assert.equal(path.dirname(resolved), fontsDir);
    assert.equal(existsSync(resolved), true, `Missing preloaded font file: ${href}`);
  }
});

test('legacy src/editor/fonts directory does not exist', () => {
  assert.equal(existsSync(path.join(root, 'src', 'editor', 'fonts')), false);
});
