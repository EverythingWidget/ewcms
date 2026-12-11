// The editor's sideways slide: a page, a template or a folder opened comes in from the right,
// one copy of the old view and one of the new, clipped to the panel's edge, so the outgoing
// view never peeks at the edge, isn't cropped, and the incoming one doesn't pop at the end.
import { test } from 'node:test';
import assert from 'node:assert/strict';


test('a page opened shows its own sections at once, not the previous page behind the curtain', async () => {
  const { targetFile } = await import('../src/editor/layout-sync.js');
  // the preview still shows Home (its curtain runs): the page picked is what the panel edits
  const home = { querySelector: () => ({ dataset: { pageFile: 'pages/pag-home.json' } }) };
  const about = 'pages/pag-about.json';
  assert.equal(targetFile({ kind: 'page', path: '/about/', file: about }, home), about);
  // a page the preview went to by itself (a link, the URL): the preview's page
  assert.equal(targetFile({ kind: 'page', path: '/' }, home), 'pages/pag-home.json');
  assert.equal(targetFile({ kind: 'page', path: '/' }, null), '');
  // (pickTarget sets the page's file before the preview navigates: target-nav.test.mjs)
});
