import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createLocalDataLayer } from '../../src/editor/server/local-data-layer.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

test('data layer contract: load, save, status and publish, the same names in both', async () => {
  const root = tempDir('data-layer-');
  fs.mkdirSync(path.join(root, 'content/en/pages'), { recursive: true });
  fs.writeFileSync(path.join(root, 'content/site.json'), '{ "version": 1, "name": "S" }\n');
  fs.writeFileSync(path.join(root, 'content/en/pages/pag-home.json'), '{ "title": "Home" }\n');
  const data = createLocalDataLayer(root);
  assert.deepEqual(Object.keys(data).sort(), ['load', 'publish', 'save', 'status']);
  const loaded = data.load();
  assert.equal(loaded.mode, 'dev');
  assert.equal(loaded.files['site.json'].name, 'S');
  assert.equal(loaded.files['pages/pag-home.json'].title, 'Home');
  assert.ok('media' in loaded && 'images' in loaded && typeof loaded.r2 === 'boolean');
});

