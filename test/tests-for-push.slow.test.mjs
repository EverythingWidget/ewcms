// covers: scripts/tests-for-push.mjs, .githooks/pre-push
// The pre-push hook runs the slow, browser and tool tests only when the push changes what they
// cover (scripts/tests-for-push.mjs): a push of files outside every covers list runs none, a
// covered file runs its test, a changed test file runs itself, and scripts/, sandbox/ or bin/ run
// test/tools.
import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { testEnv } from '../scripts/test-layout.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

const script = fileURLToPath(new URL('../scripts/tests-for-push.mjs', import.meta.url));
const ZERO = '0'.repeat(40);
// the pre-push hook sets GIT_DIR: the temporary repos must not commit into the repo being pushed
const env = testEnv();

function repo() {
  const dir = tempDir('ewcms-tests-for-push-');
  const git = (...args) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: dir, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  git('init', '-q', '-b', 'main');
  const commit = (file, text = String(Math.random())) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
    git('add', file);
    git('commit', '-q', '-m', file);
    return git('rev-parse', 'HEAD');
  };
  // which tests does pushing everything after `remote` (a sha, or none for a new branch) run?
  const runs = (remote) => {
    const local = git('rev-parse', 'HEAD');
    const r = spawnSync('bun', [script], {
      cwd: dir,
      env,
      input: `refs/heads/main ${local} refs/heads/main ${remote}\n`,
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.split('\n').filter(Boolean);
  };
  return { commit, runs, git };
}

// a repo with a slow test, a browser test and a fast test (no covers line), and the first commit
function withTests() {
  const r = repo();
  r.commit('test/publish.slow.test.mjs', '// covers: src/server/publish.mjs, src/server/save.mjs\n');
  r.commit('test/editor.browser.test.mjs', '// covers: src/editor/\n');
  r.commit('test/areas.test.mjs', "import 'x';\n");
  r.commit('test/tools/mock.test.mjs', 'x\n');
  const base = r.commit('README.md');
  return { ...r, base };
}

test('a push that changes only files outside every covers list runs no slow, browser or tool test', () => {
  const { commit, runs, base } = withTests();
  commit('src/render/page.js');
  commit('docs/notes.md');
  commit('test/areas.test.mjs', 'changed\n');
  assert.deepEqual(runs(base), []);
});

test('a push that changes a covered file runs the tests that cover it, and only those', () => {
  const { commit, runs, base } = withTests();
  commit('src/server/save.mjs');
  assert.deepEqual(runs(base), ['test/publish.slow.test.mjs']);
  commit('src/editor/svelte/Panel.svelte');
  assert.deepEqual(runs(base), ['test/editor.browser.test.mjs', 'test/publish.slow.test.mjs']);
});

test('a push that changes a test file runs that test, even when nothing it covers changed', () => {
  const { commit, runs, base } = withTests();
  commit('test/editor.browser.test.mjs', '// covers: src/editor/\n// edited\n');
  assert.deepEqual(runs(base), ['test/editor.browser.test.mjs']);
});

test('a folder entry covers the files in it, not a folder that only starts with the same letters', () => {
  const { commit, runs, base } = withTests();
  commit('src/editor-old/a.js');
  assert.deepEqual(runs(base), []);
  commit('src/editor/a.js');
  assert.deepEqual(runs(base), ['test/editor.browser.test.mjs']);
});

test('scripts/, sandbox/ and bin/ run the tool tests; a push of only older commits does not', () => {
  const { commit, runs, base } = withTests();
  commit('sandbox/kit/ready.js');
  const second = commit('src/a.js');
  assert.deepEqual(runs(base), ['test/tools/mock.test.mjs']);
  assert.deepEqual(runs(second), []);
  const third = commit('bin/other.mjs');
  assert.deepEqual(runs(second), ['test/tools/mock.test.mjs']);
  assert.deepEqual(runs(third), []);
});

test('a new branch is compared with origin/main, a deleted branch pushes nothing', () => {
  const { commit, runs, git, base } = withTests();
  git('update-ref', 'refs/remotes/origin/main', base);
  commit('src/server/publish.mjs');
  assert.deepEqual(runs(ZERO), ['test/publish.slow.test.mjs']);
  const dir = tempDir('ewcms-tests-for-push-gone-');
  const r = spawnSync('bun', [script], { cwd: dir, env, input: `(delete) ${ZERO} refs/heads/x ${'1'.repeat(40)}\n`, encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
});
