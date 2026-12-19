// covers: src/editor/server/git-env.mjs, test/helpers/test-layout.mjs, test/helpers/temp-dir.mjs
// The pre-push hook sets GIT_DIR, GIT_INDEX_FILE and GIT_WORK_TREE to the repo being
// pushed. Git these tests start must not touch that repo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { REPO_VARS, repoEnv } from '../../src/editor/server/git-env.mjs';
import { testEnv } from '../helpers/test-layout.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

const git = (cwd, ...args) =>
  execFileSync('git', args, { cwd, env: testEnv(), encoding: 'utf8' }).trim();

test('repoEnv / testEnv drop the variables that choose a repo', () => {
  const env = { PATH: '/bin', GIT_DIR: '/x', GIT_INDEX_FILE: '/x/i', GIT_SSH_COMMAND: 'ssh' };
  for (const k of REPO_VARS) env[k] = '/x';
  env.GIT_CONFIG_KEY_0 = 'core.bare';
  const r = repoEnv(env);
  assert.deepEqual(Object.keys(r).sort(), ['GIT_SSH_COMMAND', 'PATH']);
  const t = testEnv(env);
  assert.ok(!Object.keys(t).some((k) => /^GIT_(DIR|INDEX|SSH|WORK|COMMON|CONFIG_KEY)/.test(k)));
  assert.equal(t.GIT_AUTHOR_NAME, 'Test');
});

// several git runs: about 20 s, since it can pass 5 s under load on Windows
test('git run as tests and Publish run it, under a hook environment, leaves the hook repo untouched', { timeout: 20000 }, () => {
  const dir = tempDir('sentinel-');
  git(dir, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'keep.txt'), 'sentinel\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'sentinel');
  const gitDir = path.join(dir, '.git');
  const snapshot = () => ({
    config: fs.readFileSync(path.join(gitDir, 'config'), 'utf8'),
    head: fs.readFileSync(path.join(gitDir, 'HEAD'), 'utf8'),
    commit: git(dir, 'rev-parse', 'HEAD'),
    count: git(dir, 'rev-list', '--count', '--all'),
    index: fs.readFileSync(path.join(gitDir, 'index')).toString('base64'),
    status: git(dir, 'status', '--porcelain'),
    files: fs.readdirSync(dir).sort().join(),
  });
  const before = snapshot();
  // what git exports to a hook: GIT_DIR alone (absolute, as in a linked worktree), and with the
  // index and work tree too
  const hooks = [
    { GIT_DIR: gitDir },
    { GIT_DIR: gitDir, GIT_INDEX_FILE: path.join(gitDir, 'index'), GIT_WORK_TREE: dir },
  ];
  for (const vars of hooks) {
    const hook = { ...process.env, ...vars, GIT_PREFIX: '' };
    const tmp = tempDir('hooked-');
    const t = (...args) =>
      execFileSync('git', args, { cwd: tmp, env: testEnv(hook), encoding: 'utf8' }).trim();
    t('init', '-q', '-b', 'main');
    t('config', 'user.name', 'Test');
    fs.writeFileSync(path.join(tmp, 'x.txt'), 'x\n');
    t('add', '.');
    t('commit', '-qm', 'x');
    assert.equal(fs.realpathSync(t('rev-parse', '--show-toplevel')), fs.realpathSync(tmp));
    const top = execFileSync('git', ['rev-parse', '--show-toplevel'], {
      cwd: tmp,
      env: repoEnv(hook),
      encoding: 'utf8',
    }).trim();
    assert.equal(fs.realpathSync(top), fs.realpathSync(tmp));
    assert.deepEqual(snapshot(), before, Object.keys(vars).join());
  }
});
