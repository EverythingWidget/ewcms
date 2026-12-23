import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLocalDataLayer, save } from '../../src/editor/server/local-data-layer.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';
import { LANG_HEADER, THEME, ANIMATIONS } from '../../src/render/content/files.js';

const TWO = fileURLToPath(new URL('../fixtures/two-languages', import.meta.url));
const copy = () => {
  const root = tempDir('lang-files-');
  fs.cpSync(TWO, root, { recursive: true });
  return root;
};
const readJson = (root, file) => JSON.parse(fs.readFileSync(path.join(root, 'content', file), 'utf8'));

test('with active lang nl, loading and saving a page and header reads and writes content/nl; theme and animations stay shared', () => {
  const root = copy();
  const data = createLocalDataLayer(root);
  const en = data.load('en');
  const nl = data.load('nl');
  assert.equal(en.files['pages/pag-over.json'].meta.title, readJson(root, 'en/pages/pag-over.json').meta.title);
  assert.equal(nl.files['pages/pag-over.json'].meta.title, readJson(root, 'nl/pages/pag-over.json').meta.title);
  assert.notEqual(en.files['pages/pag-over.json'].meta.title, nl.files['pages/pag-over.json'].meta.title);
  assert.equal(nl.files[LANG_HEADER].labels['mn-over'], 'Over ons');
  assert.equal(en.files[LANG_HEADER].labels['mn-over'], 'About us');
  assert.deepEqual(nl.files[THEME], en.files[THEME]);
  assert.deepEqual(nl.files[ANIMATIONS], en.files[ANIMATIONS]);
  const page = {
    ...nl.files['pages/pag-over.json'],
    meta: { ...nl.files['pages/pag-over.json'].meta, title: 'Over ons nu' },
  };
  const header = {
    ...nl.files[LANG_HEADER],
    labels: { ...nl.files[LANG_HEADER].labels, 'mn-over': 'Wie we zijn' },
  };
  const r = save(
    root,
    { 'pages/pag-over.json': page, [LANG_HEADER]: header },
    () => {},
    'nl',
  );
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(readJson(root, 'nl/pages/pag-over.json').meta.title, 'Over ons nu');
  assert.equal(readJson(root, 'nl/header.json').labels['mn-over'], 'Wie we zijn');
  assert.equal(readJson(root, 'en/pages/pag-over.json').meta.title, en.files['pages/pag-over.json'].meta.title);
  assert.equal(readJson(root, 'en/header.json').labels['mn-over'], 'About us');
});
