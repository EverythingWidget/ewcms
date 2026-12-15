// #160's keys are optional (section spaceBelow, header.json logoSize, a link's newTab): content
// without them passes the check and renders as before, on every page of site A and the
// default site, published and in the editor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';
import { loadContent } from '../src/cli/content.mjs';
import { renderRoute } from '../src/render/render.js';
import { getRoutes } from '../src/render/routes.js';
import { checkContent } from '../src/render/validate.js';
import { createLocalDataLayer } from '../src/editor/server/local-data-layer.mjs';
import { warnings } from '../scripts/test-layout.mjs';
import { SITE_A } from './fixtures/index.mjs';

const DEFAULT_SITE = fileURLToPath(new URL('../default-site', import.meta.url));
const SITES = [SITE_A, DEFAULT_SITE];
const NEW_KEYS = /spaceBelow|logoSize|newTab/;

function renderAll(content) {
  const out = [];
  for (const route of getRoutes(content, { unbuilt: true })) {
    if (route.redirect) continue;
    for (const editable of [false, true]) {
      const [{ body }] = warnings(() => renderRoute(route, content, { editable, unbuilt: true }));
      out.push(body);
    }
  }
  return out;
}

test('old content: no check problem is about a new key', () => {
  for (const root of SITES) {
    const { files } = createLocalDataLayer(root).load();
    for (const [file, data] of Object.entries(files))
      for (const p of checkContent(file, data)) assert.doesNotMatch(p, NEW_KEYS, `${file}: ${p}`);
  }
});

test('old content: no space below, the theme’s logo size, and only external links in a new tab', () => {
  for (const root of SITES) {
    for (const body of renderAll(loadContent(root))) {
      assert.doesNotMatch(body, /--space-below|--logo-size/);
      const { document } = parseHTML(`<!doctype html><html><body>${body}</body></html>`);
      for (const a of document.querySelectorAll('a[target="_blank"]'))
        assert.match(a.getAttribute('href'), /^https?:\/\//, a.outerHTML);
    }
  }
});

test('spaceBelow 0 on every section renders the same HTML as leaving it out', () => {
  for (const root of SITES) {
    const content = loadContent(root);
    const zero = structuredClone(content);
    for (const page of Object.values(zero.pages || {}))
      for (const s of page?.sections || []) if (!s.synced) s.spaceBelow = 0;
    assert.deepEqual(renderAll(zero), renderAll(content));
  }
});
