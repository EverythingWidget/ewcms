import { test } from 'node:test';
import assert from 'node:assert/strict';
import { siteHeaders } from '../../src/render/headers.js';

const rulesFor = (text) => {
  const rules = new Map();
  let current;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    if (!/^\s/.test(line)) {
      assert.ok(!rules.has(line), `duplicate block ${line}`);
      rules.set(line, (current = []));
    } else current.push(line.trim());
  }
  return rules;
};

const assertAssetsImmutable = (rules) => {
  for (const pattern of ['/assets/*', '/fonts/*', '/media/*'])
    assert.deepEqual(rules.get(pattern), ['Cache-Control: public, max-age=31536000, immutable']);
};

const SECURITY = [
  'X-Content-Type-Options: nosniff',
  'Referrer-Policy: strict-origin-when-cross-origin',
  'X-Frame-Options: SAMEORIGIN',
];

test('production _headers caches hashed assets and sets security headers without noindex', () => {
  const text = siteHeaders();
  const rules = rulesFor(text);
  assertAssetsImmutable(rules);
  assert.deepEqual(rules.get('/*'), SECURITY);
  assert.doesNotMatch(text, /X-Robots-Tag/);
});

test('preview _headers adds noindex to the single /* block and keeps cache and security', () => {
  const rules = rulesFor(siteHeaders({ preview: true }));
  assertAssetsImmutable(rules);
  assert.deepEqual(rules.get('/*'), [...SECURITY, 'X-Robots-Tag: noindex']);
});

test('site _headers rules are kept after the generated ones', () => {
  const text = siteHeaders({ existing: '/api/*\n  Access-Control-Allow-Origin: *' });
  assert.deepEqual(rulesFor(text).get('/api/*'), ['Access-Control-Allow-Origin: *']);
});
