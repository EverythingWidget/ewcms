// Per-page Custom code is gone: no PAGE_SLOTS, no full-load flag, no card on the page
// Settings tab. ewcms check rejects a leftover page customCode key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkContent } from '../src/render/validate.js';

const root = fileURLToPath(new URL('..', import.meta.url));

test('a page customCode key is a check error', () => {
  const hits = checkContent('pages/about/index.json', {
    version: 1,
    kind: 'page',
    id: 'pag-ccgn',
    customCode: { headEnd: { html: '<x></x>', needsConsent: false } },
  });
  assert.ok(
    hits.some((m) => /"customCode" must be left out: Custom code is site-wide/.test(m)),
    hits.join('\n'),
  );
});

test('per-page Custom code stays gone: no PAGE_SLOTS, mustFullLoad, or page Settings card', () => {
  const skipDir = new Set(['node_modules', '.generated', '.git', 'dist', 'coverage', 'sandbox']);
  const hits = [];
  // data-custom-code as a <main> flag, not the editor's data-custom-code-slot
  const needle =
    /PAGE_SLOTS|hasPageCustomCode|mustFullLoad|page-settings:[^`]*custom-code|data-custom-code(?!-slot)/;
  const consider = (rel, s) => {
    if (rel.startsWith('test/page-custom-code-gone.test.mjs')) return;
    if (needle.test(s)) hits.push(rel);
  };
  const walk = (dir, rel) => {
    for (const n of readdirSync(dir, { withFileTypes: true })) {
      if (skipDir.has(n.name)) continue;
      const p = `${dir}/${n.name}`;
      const r = rel ? `${rel}/${n.name}` : n.name;
      if (n.isDirectory()) walk(p, r);
      else if (/\.(js|mjs|svelte|scss|html|md)$/.test(n.name))
        consider(r, readFileSync(p, 'utf8'));
    }
  };
  walk(`${root}/src`, 'src');
  walk(`${root}/docs`, 'docs');
  consider('README.md', readFileSync(`${root}/README.md`, 'utf8'));
  consider('CHANGELOG.md', readFileSync(`${root}/CHANGELOG.md`, 'utf8'));
  consider('index.html', readFileSync(`${root}/index.html`, 'utf8'));
  assert.deepEqual(hits, [], hits.join(', '));
});
