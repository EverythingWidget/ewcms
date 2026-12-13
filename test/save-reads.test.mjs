// #145: saving one page reads the content folder once, and a draft push reads no file contents
// just for the names of the editable files. Counts readFileSync calls on a temp copy of site A.
import { test } from 'bun:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SITE_A } from './fixtures/index.mjs';
import { tempDir } from './helpers/temp-dir.mjs';
import { save } from '../src/editor/server/local-data-layer.mjs';
import { draftOp } from '../src/editor/server/editor-server.mjs';

const site = () => {
  const root = tempDir('save-reads-');
  fs.cpSync(SITE_A, root, { recursive: true });
  return root;
};
const pageData = (root) =>
  JSON.parse(fs.readFileSync(path.join(root, 'content/en/pages/pag-boha.json'), 'utf8'));

function readsDuring(root, fn) {
  const real = fs.readFileSync;
  const reads = [];
  fs.readFileSync = function (f, ...a) {
    if (String(f).startsWith(root))
      reads.push(path.relative(root, String(f)).split(path.sep).join('/'));
    return real.call(this, f, ...a);
  };
  try {
    return { result: fn(), reads };
  } finally {
    fs.readFileSync = real;
  }
}
const times = (reads) => {
  const m = {};
  for (const f of reads) m[f] = (m[f] || 0) + 1;
  return m;
};

test('saving one page reads each content file at most once', () => {
  const root = site();
  const data = pageData(root);
  const { result, reads } = readsDuring(root, () =>
    save(root, { 'pages/pag-boha.json': { ...data, curtainText: 'Saved' } }),
  );
  assert.equal(result.status, 200, JSON.stringify(result.body));
  const pages = Object.entries(times(reads)).filter(([f]) => f.startsWith('content/en/pages/'));
  assert.ok(pages.length > 1);
  for (const [f, n] of Object.entries(times(reads)))
    if (f.startsWith('content/') && f !== 'content/site.json')
      assert.ok(n <= 1, f + ' read ' + n + ' times');
  // site.json: once as content, and once to find the language folder (site config, cached after)
  assert.ok(times(reads)['content/site.json'] <= 2);
  const saved = JSON.parse(
    fs.readFileSync(path.join(root, 'content/en/pages/pag-boha.json'), 'utf8'),
  );
  assert.equal(saved.curtainText, 'Saved');
});

test('saving routes.json still checks the routes, reading the folder once', () => {
  const root = site();
  const routes = JSON.parse(fs.readFileSync(path.join(root, 'content/routes.json'), 'utf8'));
  const { result, reads } = readsDuring(root, () => save(root, { 'routes.json': routes }));
  assert.equal(result.status, 200, JSON.stringify(result.body));
  for (const [f, n] of Object.entries(times(reads)))
    if (f.startsWith('content/en/')) assert.ok(n <= 1, f + ' read ' + n + ' times');
});

test('a draft push reads no file contents just for names, and answers as before', () => {
  const root = site();
  const data = pageData(root);
  const { result, reads } = readsDuring(root, () =>
    draftOp(root, {}, { 'pages/pag-boha.json': data, 'pages/pag-none.json': data }, 'sess1'),
  );
  assert.deepEqual(result, {
    status: 200,
    body: { ok: true, files: ['pages/pag-boha.json'], skipped: ['pages/pag-none.json'] },
  });
  assert.deepEqual(
    reads.filter((f) => f !== 'content/site.json'),
    [],
  );
});
