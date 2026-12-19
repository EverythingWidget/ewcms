import { test } from 'node:test';
import assert from 'node:assert/strict';


test('a page opened shows its own sections at once, not the previous page behind the curtain', async () => {
  const { targetFile } = await import('../../src/editor/overlay/layout-sync.js');
  const home = { querySelector: () => ({ dataset: { pageFile: 'pages/pag-home.json' } }) };
  const about = 'pages/pag-about.json';
  assert.equal(targetFile({ kind: 'page', path: '/about/', file: about }, home), about);
  assert.equal(targetFile({ kind: 'page', path: '/' }, home), 'pages/pag-home.json');
  assert.equal(targetFile({ kind: 'page', path: '/' }, null), '');
});
