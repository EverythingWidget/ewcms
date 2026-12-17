// covers: src/editor/server/, src/editor/lib/, src/cli/, src/render/, src/widgets/index.js, scripts/test-layout.mjs, test/helpers/temp-dir.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { useTestEnv } from '../scripts/test-layout.mjs';
import { status, publish } from '../src/editor/server/local-data-layer.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

// Run from a git hook (pre-push), GIT_DIR & co. point at the real repo: every git here (and the
// editor's, which inherits this process's environment) must only see the temp repos.
useTestEnv();

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const real = (p) => fs.realpathSync(p);

// #152: publish checks the content, so the pages here are valid ones; `text` tells versions apart.
const page = (id, text = id) =>
  JSON.stringify({ version: 1, kind: 'page', id, curtainText: text, sections: [] }) + '\n';

/** A repo with content/en/pages/pag-aaaa.json and pag-cccc.json, pushed to a bare "origin". */
function repo() {
  const dir = tempDir('publish-');
  const origin = path.join(dir, 'origin.git');
  const root = path.join(dir, 'site');
  git(dir, 'init', '-q', '--bare', '-b', 'main', origin);
  git(dir, 'init', '-q', '-b', 'main', root);
  // before any write: git sees the temp repo, nothing else
  assert.equal(real(git(root, 'rev-parse', '--show-toplevel')), real(root));
  assert.equal(real(path.resolve(root, git(root, 'rev-parse', '--git-dir'))), real(`${root}/.git`));
  for (const f of ['pag-aaaa.json', 'pag-cccc.json', 'pag-home.json', 'pag-nfnd.json']) {
    const file = path.join(root, 'content/en/pages', f);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, page(f.slice(0, -5)));
  }
  fs.writeFileSync(
    path.join(root, 'content/en/footer.json'),
    '{ "version": 1, "sections": [] }\n',
  );
  fs.writeFileSync(path.join(root, 'notes.txt'), 'x\n');
  fs.writeFileSync(
    path.join(root, 'content/routes.json'),
    '{ "version": 1, "routes": { "/": "pag-home", "/404/": "pag-nfnd" }, "redirects": [] }\n',
  );
  git(root, 'add', '.');
  git(root, 'commit', '-qm', 'init');
  git(root, 'remote', 'add', 'origin', origin);
  git(root, 'push', '-q', '-u', 'origin', 'main');
  return { root, origin };
}

test('publish: a git mv rename commits the new path and the removal of the old one', async () => {
  const { root, origin } = repo();
  git(root, 'mv', 'content/en/pages/pag-aaaa.json', 'content/en/pages/pag-bbbb.json');
  // the moved page carries its new id, or the content check refuses it
  fs.writeFileSync(path.join(root, 'content/en/pages/pag-bbbb.json'), page('pag-bbbb', 'pag-aaaa'));
  fs.rmSync(path.join(root, 'content/en/pages/pag-cccc.json'));
  fs.appendFileSync(path.join(root, 'notes.txt'), 'staged, not content\n');
  git(root, 'add', 'notes.txt');

  const s = await status(root);
  assert.deepEqual(
    s.files.map((f) => `${f.status} ${f.name || f.path}`),
    [
      'deleted pages/pag-aaaa.json',
      'new pages/pag-bbbb.json',
      'deleted pages/pag-cccc.json',
      'modified notes.txt',
    ],
  );
  const r = await publish(root, 'Rename a to b');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const files = git(origin, 'ls-tree', '-r', '--name-only', 'main').split('\n');
  assert.deepEqual(files, [
    'content/en/footer.json',
    'content/en/pages/pag-bbbb.json',
    'content/en/pages/pag-home.json',
    'content/en/pages/pag-nfnd.json',
    'content/routes.json',
    'notes.txt',
  ]);
  // the staged change outside content/ is in the commit too: nothing left
  assert.equal(git(root, 'status', '--porcelain'), '');
  assert.match(git(origin, 'show', 'main:notes.txt'), /staged, not content/);
});

test('status and publish: the shared files at the content root (content/header.json)', async () => {
  const { root, origin } = repo();
  fs.writeFileSync(path.join(root, 'content/header.json'), '{ "version": 1, "header": [] }\n');
  fs.writeFileSync(
    path.join(root, 'content/site.json'),
    '{ "version": 1, "url": "https://example.com" }\n',
  );
  // not content, a stray file next to them: published too
  fs.writeFileSync(path.join(root, 'content/notes.json'), '{}\n');
  const s = await status(root);
  assert.deepEqual(
    s.files.map((f) => `${f.status} ${f.name} ${f.path} ${f.group}`),
    [
      'new header.json content/header.json content',
      'new site.json content/site.json content',
      'new undefined content/notes.json other',
    ],
  );
  const r = await publish(root, 'Shared files');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const files = git(origin, 'ls-tree', '-r', '--name-only', 'main').split('\n');
  assert.ok(files.includes('content/header.json') && files.includes('content/site.json'));
  assert.ok(files.includes('content/notes.json'));
});
