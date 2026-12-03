// #19 naming: a section's content height is "auto" (the editor's Auto: as tall as its widgets),
// not "fit"; "fit" keeps only its other meanings (a text line's Full-width line, a content box's
// Fit / Fill). The section background image's fit is cover | contain | repeat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HEIGHTS, heightOf, phoneHeightOf, sectionClass } from '../src/render/layout/index.js';
import { FITS } from '../src/render/layout/background.js';
import { checkContent } from '../src/render/validate.js';
import { omitDefaults } from '../src/render/defaults.js';

const F = 'pages/index.json';
const page = (s) => ({
  version: 1,
  kind: 'page',
  id: 'pag-t001',
  sections: [{ id: 'sec-t001', widgets: [], ...s }],
});

test('a section height is auto by default; "fit" is no height', () => {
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
  const settings = readFileSync(
    new URL('../src/editor/svelte/SectionSettings.svelte', import.meta.url),
    'utf8',
  );
  assert.match(settings, /\['auto', 'Auto: as tall as its widgets', 0\]/);
  const css = readFileSync(new URL('../src/client/styles/_layout.scss', import.meta.url), 'utf8');
  assert.match(css, /\.sec--mh-auto,/);
  assert.doesNotMatch(css, /mh-fit/);
});

test("a background image's placement: cover, contain or repeat", () => {
  assert.deepEqual(FITS, ['cover', 'contain', 'repeat']);
});
