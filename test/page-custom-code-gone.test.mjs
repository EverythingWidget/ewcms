// Custom code is site-wide: ewcms check rejects a leftover page customCode key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkContent } from '../src/render/validate.js';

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

