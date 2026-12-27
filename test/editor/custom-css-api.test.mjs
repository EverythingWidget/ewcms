import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createLocalDataLayer, save } from '../../src/editor/server/local-data-layer.mjs';
import { draftOp } from '../../src/editor/server/editor-server.mjs';
import { CUSTOM_CSS } from '../../src/render/content/files.js';
import { SITE_A } from '../fixtures/index.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

const site = () => {
  const root = tempDir('custom-css-api-');
  fs.cpSync(SITE_A, root, { recursive: true });
  return root;
};

test('the editor API reads, writes and clears theme/custom.css', () => {
  const root = site();
  const data = createLocalDataLayer(root);
  assert.equal(data.load().files[CUSTOM_CSS], '');

  const css = '.hero { color: red; }\n';
  const wrote = save(root, { [CUSTOM_CSS]: css });
  assert.equal(wrote.status, 200);
  assert.equal(fs.readFileSync(path.join(root, 'theme/custom.css'), 'utf8'), css);
  assert.equal(data.load().files[CUSTOM_CSS], css);

  const cleared = save(root, { [CUSTOM_CSS]: '  \n' });
  assert.equal(cleared.status, 200);
  assert.equal(fs.existsSync(path.join(root, 'theme/custom.css')), false);
  assert.equal(data.load().files[CUSTOM_CSS], '');
});

test('the editor API rejects path traversal for theme/custom.css', () => {
  const root = site();
  for (const name of [
    '../theme/custom.css',
    'theme/../custom.css',
    'theme/custom.css/../../content/site.json',
    '/etc/passwd',
    'theme/overrides.scss',
  ]) {
    const r = save(root, { [name]: 'body { color: red; }' });
    assert.equal(r.status, 400, name);
    assert.match(r.body.error, /Not writable/);
  }
  assert.equal(fs.existsSync(path.join(root, 'theme/custom.css')), false);
});

test('drafts keep theme/custom.css text and skip a non-text value', () => {
  const root = site();
  const drafts = {};
  const kept = draftOp(root, drafts, { [CUSTOM_CSS]: 'a { color: blue; }' }, 'sess-css');
  assert.equal(kept.status, 200);
  assert.deepEqual(kept.body.files, [CUSTOM_CSS]);
  assert.equal(drafts['sess-css'][CUSTOM_CSS], 'a { color: blue; }');

  const skipped = draftOp(root, drafts, { [CUSTOM_CSS]: { html: 'nope' } }, 'sess-css');
  assert.equal(skipped.status, 200);
  assert.deepEqual(skipped.body.skipped, [CUSTOM_CSS]);
});
