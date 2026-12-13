// #19 naming: a section's content height is "auto" (the editor's Auto: as tall as its widgets),
// not "fit"; "fit" keeps only its other meanings (a text line's Full-width line, a content box's
// Fit / Fill). The section background image's fit is cover | contain | repeat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { after } from 'node:test';
import { cleanup, document, load, loadModule } from './helpers/dom.mjs';
import { createStore } from '../src/editor/store.js';
import { HEIGHTS, heightOf, phoneHeightOf, sectionClass } from '../src/render/layout/index.js';
import { BG_SIZES } from '../src/render/layout/background.js';
import { checkContent } from '../src/render/validate.js';
import { omitDefaults } from '../src/render/defaults.js';

const F = 'pages/pag-home.json';
const page = (s) => ({
  version: 1,
  kind: 'page',
  id: 'pag-t001',
  sections: [{ id: 'sec-t001', widgets: [], ...s }],
});

test('a section height is auto by default; "fit" is no height', async () => {
  assert.deepEqual(HEIGHTS, ['custom', 'auto', 'third', 'half', 'full']);
  assert.equal(heightOf({}), 'auto');
  assert.equal(heightOf({ height: 'fit' }), 'auto');
  assert.equal(phoneHeightOf({ height: 'half', phone: { height: 'auto' } }), 'auto');
  assert.equal(sectionClass({ height: 'auto' }), 'sec');
  assert.equal(
    sectionClass({ height: 'half', phone: { height: 'auto' } }),
    'sec sec--h-half sec--mh-auto',
  );
  assert.deepEqual(checkContent(F, page({ height: 'half' })), []);
  assert.match(
    checkContent(F, page({ height: 'fit' })).join(),
    /"height" must be one of custom, auto, third, half, full/,
  );
  // the default is left out on save
  assert.equal('height' in omitDefaults(F, page({ height: 'auto' })).sections[0], false);
  // the shown option: mount the real section settings and read its buttons' labels
  const store = createStore();
  store.load({ [F]: page({}) });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const { Component, mount, flushSync } = await load('sections/SectionSettings.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, { target, props: { live, file: F, at: 0, sections: store.current[F].sections } });
  flushSync();
  const labels = [...target.querySelectorAll('button')].map(
    (b) => b.getAttribute('aria-label') || b.getAttribute('title') || b.textContent.trim(),
  );
  assert.ok(labels.includes('Auto: as tall as its widgets'), labels.join(' | '));
});

after(cleanup);

test("a background image's placement: cover, contain or repeat", () => {
  assert.deepEqual(BG_SIZES, ['cover', 'contain', 'repeat']);
});
