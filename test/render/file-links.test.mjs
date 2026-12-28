import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hrefOf, linkProblem, newTabAttrs } from '../../src/render/hrefs.js';
import { isSafeFileName } from '../../src/render/files.js';
import { checkContent } from '../../src/render/check/validate.js';
import { checkContentOf } from '../../src/cli/cli.mjs';
import { checkLinks } from '../../src/cli/check-links.mjs';
import { copySiteFiles } from '../../src/node/files.mjs';
import { loadSiteConfig } from '../../src/node/site-config.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

const GUIDE = fileURLToPath(new URL('../fixtures/agent-guide', import.meta.url));
const HOME = 'content/en/pages/pag-home.json';

test('{ "file" } is a link kind, with a safe name and optional newTab', () => {
  assert.equal(linkProblem({ file: 'brochure.pdf' }), null);
  assert.equal(linkProblem({ file: 'brochure.pdf', newTab: true }), null);
  assert.match(linkProblem({ file: '../secret.pdf' }), /file name inside files/);
  assert.match(linkProblem({ file: 'a/b.pdf' }), /file name inside files/);
  assert.match(linkProblem({ file: 'ok.pdf', page: 'pag-home' }), /one of/);
  assert.equal(isSafeFileName('brochure.pdf'), true);
  assert.equal(isSafeFileName('..'), false);
  assert.equal(isSafeFileName('../x.pdf'), false);
  assert.equal(isSafeFileName('a/b.pdf'), false);
  assert.deepEqual(checkContent('files.json', { version: 1, files: { 'brochure.pdf': { size: 12 } } }), []);
  assert.match(
    checkContent('files.json', { version: 1, files: { '../x.pdf': { size: 1 } } }).join('\n'),
    /file name inside files/,
  );
});

test('hrefOf resolves a local file to /files/<name> and an R2 file to mediaUrl', () => {
  const local = {
    files: { 'brochure.pdf': { name: 'brochure.pdf', source: 'local' } },
    site: {},
  };
  assert.equal(hrefOf(local, { file: 'brochure.pdf' }), '/files/brochure.pdf');
  const r2 = {
    files: { 'brochure.pdf': { name: 'brochure.pdf', source: 'r2' } },
    site: { mediaUrl: 'https://cdn.example.com' },
  };
  assert.equal(hrefOf(r2, { file: 'brochure.pdf' }), 'https://cdn.example.com/files/brochure.pdf');
  assert.match(newTabAttrs({ file: 'brochure.pdf', newTab: true }, '/files/brochure.pdf'), /target="_blank"/);
});

test('hrefOf rejects path traversal and still names a missing file as /files/<name>', () => {
  const warns = [];
  const orig = console.warn;
  console.warn = (m) => warns.push(String(m));
  try {
    assert.equal(hrefOf({ files: {} }, { file: '../x.pdf' }, 'a button'), '#');
    assert.equal(hrefOf({ files: {} }, { file: 'gone.pdf' }, 'a button'), '/files/gone.pdf');
  } finally {
    console.warn = orig;
  }
  assert.match(warns.join('\n'), /not a file name/);
  assert.match(warns.join('\n'), /gone\.pdf.*isn't there/);
});

test('ewcms check reports a missing file, and a present local file passes', async () => {
  const root = tempDir('file-check-');
  fs.cpSync(GUIDE, root, { recursive: true });
  const page = JSON.parse(fs.readFileSync(path.join(root, HOME), 'utf8'));
  page.sections[0].widgets[1].config.link = { file: 'brochure.pdf' };
  fs.writeFileSync(path.join(root, HOME), JSON.stringify(page, null, 2));
  const missing = await checkContentOf(root);
  assert.match(missing.join('\n'), /brochure\.pdf.*isn't there/);
  fs.mkdirSync(path.join(root, 'files'), { recursive: true });
  fs.writeFileSync(path.join(root, 'files', 'brochure.pdf'), '%PDF');
  assert.deepEqual(await checkContentOf(root), []);
});

test('ewcms check --links sees a missing /files/ href in the built site', () => {
  const dist = tempDir('file-links-');
  fs.mkdirSync(path.join(dist, 'files'), { recursive: true });
  fs.writeFileSync(path.join(dist, 'index.html'), '<a href="/files/brochure.pdf">PDF</a>');
  assert.deepEqual(checkLinks(dist).broken, ['index.html: href="/files/brochure.pdf"']);
  fs.writeFileSync(path.join(dist, 'files', 'brochure.pdf'), '%PDF');
  assert.deepEqual(checkLinks(dist).broken, []);
});

test('build copies local files/ into dist/files', () => {
  const root = tempDir('file-copy-');
  fs.mkdirSync(path.join(root, 'files'), { recursive: true });
  fs.writeFileSync(path.join(root, 'files', 'brochure.pdf'), '%PDF');
  const out = path.join(root, 'dist');
  fs.mkdirSync(out);
  const site = { ...loadSiteConfig(root), filesDir: path.join(root, 'files') };
  assert.deepEqual(copySiteFiles(site, out), ['brochure.pdf']);
  assert.equal(fs.readFileSync(path.join(out, 'files', 'brochure.pdf'), 'utf8'), '%PDF');
});
