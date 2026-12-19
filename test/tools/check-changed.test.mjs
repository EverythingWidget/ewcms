import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gitOrThrow } from '../../scripts/ticket-git.mjs';
import { checkChanged, listChangedFiles, partitionChangedFiles } from '../../scripts/check-changed.mjs';

function makeRepo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'check-changed-'));
  gitOrThrow(root, ['init', '-q', '-b', 'main']);
  gitOrThrow(root, ['config', 'user.email', 't@t']);
  gitOrThrow(root, ['config', 'user.name', 't']);
  fs.mkdirSync(path.join(root, 'src'));
  fs.mkdirSync(path.join(root, 'test'));
  fs.writeFileSync(path.join(root, 'src/a.mjs'), 'export const a = 1;\n');
  fs.writeFileSync(path.join(root, 'src/gone.mjs'), 'x\n');
  fs.writeFileSync(path.join(root, 'test/a.test.mjs'), 'x\n');
  gitOrThrow(root, ['add', '.']);
  gitOrThrow(root, ['commit', '-q', '-m', 'init']);
  return { root, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}

test('partitions changed files into eslint, stylelint and fast test targets', () => {
  const files = ['src/a.mjs', 'src/b.svelte', 'src/c.scss', 'docs/d.scss', 'scripts/e.cjs', 'test/f.test.mjs', 'test/g.browser.test.mjs', 'README.md'];
  const targets = partitionChangedFiles(files, { testFiles: ['test/unit/a.test.mjs', 'test/e.test.mjs', 'test/other.test.mjs'] });
  assert.deepEqual(targets.eslint, ['src/a.mjs', 'src/b.svelte', 'scripts/e.cjs', 'test/f.test.mjs', 'test/g.browser.test.mjs']);
  assert.deepEqual(targets.stylelint, ['src/b.svelte', 'src/c.scss']);
  assert.deepEqual(targets.tests.sort(), ['test/e.test.mjs', 'test/f.test.mjs', 'test/unit/a.test.mjs']);
});

test('working-tree mode includes untracked files, staged mode only staged ones, both skip deleted files', () => {
  const repo = makeRepo();
  try {
    fs.writeFileSync(path.join(repo.root, 'src/a.mjs'), 'export const a = 2;\n');
    fs.writeFileSync(path.join(repo.root, 'src/new.mjs'), 'x\n');
    fs.rmSync(path.join(repo.root, 'src/gone.mjs'));
    assert.deepEqual(listChangedFiles({ cwd: repo.root }).sort(), ['src/a.mjs', 'src/new.mjs']);
    assert.deepEqual(listChangedFiles({ cwd: repo.root, staged: true }), []);
    gitOrThrow(repo.root, ['add', 'src/new.mjs']);
    assert.deepEqual(listChangedFiles({ cwd: repo.root, staged: true }), ['src/new.mjs']);
  } finally {
    repo.cleanup();
  }
});

test('passes without running anything when no checkable files changed', () => {
  const repo = makeRepo();
  try {
    fs.writeFileSync(path.join(repo.root, 'notes.txt'), 'x\n');
    const calls = [];
    const result = checkChanged({ cwd: repo.root, run: (cwd, args) => calls.push(args) });
    assert.equal(result.ok, true);
    assert.deepEqual(calls, []);
  } finally {
    repo.cleanup();
  }
});

test('stops at the first failing check', () => {
  const repo = makeRepo();
  try {
    fs.writeFileSync(path.join(repo.root, 'src/a.mjs'), 'export const a = 2;\n');
    const calls = [];
    const result = checkChanged({ cwd: repo.root, run: (cwd, args) => (calls.push(args), false) });
    assert.equal(result.ok, false);
    assert.equal(result.failed, 'eslint');
    assert.equal(calls.length, 1);
  } finally {
    repo.cleanup();
  }
});

test('runs matching fast tests and passes when every check succeeds', () => {
  const repo = makeRepo();
  try {
    fs.writeFileSync(path.join(repo.root, 'src/a.mjs'), 'export const a = 2;\n');
    const calls = [];
    const result = checkChanged({ cwd: repo.root, run: (cwd, args) => (calls.push(args), true) });
    assert.equal(result.ok, true);
    assert.deepEqual(result.ran, ['eslint', 'bun test']);
    assert.ok(calls[1].includes('./test/a.test.mjs'));
  } finally {
    repo.cleanup();
  }
});
