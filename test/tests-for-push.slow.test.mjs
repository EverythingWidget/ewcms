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
const hook = fileURLToPath(new URL('../.githooks/pre-push', import.meta.url));
const repoRoot = fileURLToPath(new URL('..', import.meta.url));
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
  // git mv, so git sees a rename
  const rename = (from, to) => {
    fs.mkdirSync(path.dirname(path.join(dir, to)), { recursive: true });
    git('mv', from, to);
    git('commit', '-q', '-m', 'rename ' + from);
  };
  return { commit, runs, git, rename, dir };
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

const ALL = ['test/editor.browser.test.mjs', 'test/publish.slow.test.mjs', 'test/tools/mock.test.mjs'];

test('a remote sha that is not in the local repo runs every slow, browser and tool test, not none', () => {
  const { commit, runs } = withTests();
  commit('docs/notes.md');
  assert.deepEqual(runs('1'.repeat(40)), ALL);
});

test('a new branch with no origin/main to compare with runs every slow, browser and tool test', () => {
  const { commit, runs } = withTests();
  commit('docs/notes.md');
  assert.deepEqual(runs(ZERO), ALL);
});

test('a renamed covered file runs the test that covers its old name', () => {
  const { commit, runs, rename } = withTests();
  const from = commit('src/server/save.mjs');
  rename('src/server/save.mjs', 'src/elsewhere/save.mjs');
  assert.deepEqual(runs(from), ['test/publish.slow.test.mjs']);
});

test('a change to package.json, bun.lock or bunfig.toml runs every slow, browser and tool test', () => {
  const { commit, runs } = withTests();
  for (const f of ['package.json', 'bun.lock', 'bunfig.toml']) {
    const before = commit('docs/notes.md');
    commit(f, f === 'bunfig.toml' ? '# test\n' : '{}\n');
    assert.deepEqual(runs(before), ALL, f);
  }
});

// the hook's own bun commands are recorded by a stand-in bun on PATH, which answers the picker
// with two test files, so the recorded commands show how the hook starts the chosen tests
test('the hook starts the chosen tests with --parallel, one process per file', () => {
  const bin = tempDir('ewcms-fake-bun-');
  const log = path.join(bin, 'calls.txt');
  fs.writeFileSync(
    path.join(bin, 'bun'),
    '#!/bin/sh\necho "$*" >> "' + log + '"\ncase "$*" in *tests-for-push.mjs*) printf \'test/a.slow.test.mjs\\ntest/b.browser.test.mjs\\n\';; esac\nexit 0\n',
    { mode: 0o755 },
  );
  const r = spawnSync('sh', [hook], {
    cwd: repoRoot,
    env: { ...env, PATH: bin + ':' + process.env.PATH },
    input: 'refs/heads/main ' + '2'.repeat(40) + ' refs/heads/main ' + '3'.repeat(40) + '\n',
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
  const calls = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean);
  const chosen = calls.find((c) => c.includes('./test/a.slow.test.mjs'));
  assert.ok(chosen, calls.join(' | '));
  assert.match(chosen, /^test --parallel /);
  assert.ok(chosen.includes('./test/b.browser.test.mjs'), chosen);
});
