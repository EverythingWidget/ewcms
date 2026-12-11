// Header (Pages › Header): Menu and Elements tabs (the menu tree: header-menu-tree.test.mjs);
// Elements holds Title, Logo, CTA and Labels as collapsible cards.
import { test } from 'node:test';
import assert from 'node:assert/strict';


test('areas: Header names the menu, logo and button', async () => {
  const { areaOf } = await import('../src/editor/areas.js');
  assert.equal(areaOf('header').subtitle(), 'The menu, logo and button');
});
