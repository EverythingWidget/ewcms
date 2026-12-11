// The pre-push hook runs the tool tests (test/tools) only when a push changes scripts/, sandbox/
// or bin/ (scripts/tools-changed.mjs): a push that touches only src/ skips them, one that
// touches scripts/mock-copy.mjs runs them.
import { test } from 'bun:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { testEnv } from '../scripts/test-layout.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

const script = path.resolve(import.meta.dirname, '../scripts/tools-changed.mjs');
const ZERO = '0'.repeat(40);
// the pre-push hook sets GIT_DIR: the temporary repos must not commit into the repo being pushed
const env = testEnv();

function repo() {
  const dir = tempDir('ewcms-tools-changed-');
  const git = (...args) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: dir, env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  git('init', '-q', '-b', 'main');
  const commit = (file) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), String(Math.random()));
    git('add', file);
    git('commit', '-q', '-m', file);
    return git('rev-parse', 'HEAD');
  };
  // does pushing everything after `remote` (a sha, or none for a new branch) run the tool tests?
  const runs = (remote) => {
    const local = git('rev-parse', 'HEAD');
    const r = spawnSync('bun', [script], {
      cwd: dir,
      env,
      input: `refs/heads/main ${local} refs/heads/main ${remote}\n`,
      encoding: 'utf8',
    });
    assert.ok(r.status === 0 || r.status === 1, r.stderr);
    return r.status === 0;
  };
  return { commit, runs };
}

test('a push that touches only src/ skips the tool tests; one that touches scripts/mock-copy.mjs runs them', () => {
  const { commit, runs } = repo();
  const base = commit('README.md');
  commit('src/editor/areas.js');
  commit('test/areas.test.mjs');
  assert.equal(runs(base), false);
  commit('scripts/mock-copy.mjs');
  assert.equal(runs(base), true);
});

test('sandbox/ and bin/ run the tool tests too; a push of only older commits does not', () => {
  const { commit, runs } = repo();
  const first = commit('sandbox/kit/ready.js');
  const second = commit('src/a.js');
  assert.equal(runs(first), false);
  const third = commit('bin/ewcms.mjs');
  assert.equal(runs(second), true);
  assert.equal(runs(third), false);
  assert.equal(runs(first), true);
});

test('a deleted branch pushes nothing', () => {
  const { commit } = repo();
  commit('scripts/a.mjs');
  const r = spawnSync('bun', [script], { env, input: `(delete) ${ZERO} refs/heads/x ${'1'.repeat(40)}\n`, encoding: 'utf8' });
  assert.equal(r.status, 1);
});
