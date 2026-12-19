// covers: scripts/ticket-start.mjs scripts/ticket-land.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { git, gitOrThrow } from '../../scripts/ticket-git.mjs';
import { ticketStart } from '../../scripts/ticket-start.mjs';
import { ticketLand } from '../../scripts/ticket-land.mjs';

function makeRepo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ticket-git-'));
  const remote = path.join(root, 'remote.git');
  const work = path.join(root, 'work');
  gitOrThrow(root, ['init', '--bare', '-b', 'main', remote]);
  gitOrThrow(root, ['init', '-b', 'main', work]);
  for (const [key, value] of [['user.name', 'Test'], ['user.email', 'test@example.com'], ['commit.gpgsign', 'false'], ['core.hooksPath', path.join(root, 'hooks')]]) {
    gitOrThrow(work, ['config', key, value]);
  }
  fs.writeFileSync(path.join(work, 'a.txt'), 'one\n');
  gitOrThrow(work, ['add', 'a.txt']);
  gitOrThrow(work, ['commit', '-m', 'init']);
  gitOrThrow(work, ['remote', 'add', 'origin', remote]);
  gitOrThrow(work, ['push', '-u', 'origin', 'main']);
  return { root, remote, work, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}

function pushFromClone(repo) {
  const other = path.join(repo.root, 'other');
  gitOrThrow(repo.root, ['clone', repo.remote, other]);
  gitOrThrow(other, ['config', 'user.name', 'Other']);
  gitOrThrow(other, ['config', 'user.email', 'other@example.com']);
  fs.writeFileSync(path.join(other, 'b.txt'), 'remote\n');
  gitOrThrow(other, ['add', 'b.txt']);
  gitOrThrow(other, ['commit', '-m', 'remote change']);
  gitOrThrow(other, ['push', 'origin', 'main']);
}

test('ticket:start syncs main and creates the ticket branch, ignoring untracked files', () => {
  const repo = makeRepo();
  try {
    pushFromClone(repo);
    fs.writeFileSync(path.join(repo.work, 'untracked.txt'), 'x');
    assert.equal(ticketStart({ cwd: repo.work, number: '#274', slug: 'Git Wrappers!' }), 'ticket-274-git-wrappers');
    assert.equal(gitOrThrow(repo.work, ['rev-parse', '--abbrev-ref', 'HEAD']), 'ticket-274-git-wrappers');
    assert.ok(fs.existsSync(path.join(repo.work, 'b.txt')));
  } finally {
    repo.cleanup();
  }
});

test('ticket:start refuses when tracked files are dirty', () => {
  const repo = makeRepo();
  try {
    fs.writeFileSync(path.join(repo.work, 'a.txt'), 'changed\n');
    assert.throws(() => ticketStart({ cwd: repo.work, number: '274', slug: 'x' }), /uncommitted/);
    assert.equal(gitOrThrow(repo.work, ['rev-parse', '--abbrev-ref', 'HEAD']), 'main');
  } finally {
    repo.cleanup();
  }
});

test('ticket:land refuses on main and when nothing is staged', () => {
  const repo = makeRepo();
  try {
    fs.writeFileSync(path.join(repo.work, 'a.txt'), 'changed\n');
    gitOrThrow(repo.work, ['add', 'a.txt']);
    assert.throws(() => ticketLand({ cwd: repo.work, number: '274', subject: 'S' }), /main/);
    gitOrThrow(repo.work, ['stash']);
    gitOrThrow(repo.work, ['checkout', '-b', 'ticket-274-x']);
    assert.throws(() => ticketLand({ cwd: repo.work, number: '274', subject: 'S' }), /Nothing is staged/);
  } finally {
    repo.cleanup();
  }
});

test('ticket:land commits as Eeliya with Closes trailer, ff-merges, pushes and deletes the branch', () => {
  const repo = makeRepo();
  try {
    ticketStart({ cwd: repo.work, number: '274', slug: 'x' });
    fs.writeFileSync(path.join(repo.work, 'c.txt'), 'new\n');
    gitOrThrow(repo.work, ['add', 'c.txt']);
    const sha = ticketLand({ cwd: repo.work, number: '#274', subject: 'Add c' });
    assert.equal(sha, gitOrThrow(repo.remote, ['rev-parse', '--short', 'main']));
    assert.equal(gitOrThrow(repo.work, ['rev-parse', '--abbrev-ref', 'HEAD']), 'main');
    assert.equal(gitOrThrow(repo.remote, ['log', '-1', '--format=%an <%ae>', 'main']), 'Eeliya Rasta <eeliya@photo-motion.com>');
    assert.match(gitOrThrow(repo.remote, ['log', '-1', '--format=%B', 'main']), /^Add c\n\nCloses #274/);
    assert.equal(git(repo.work, ['rev-parse', '--verify', '--quiet', 'refs/heads/ticket-274-x']).ok, false);
  } finally {
    repo.cleanup();
  }
});

test('ticket:land stops without discarding commits when pre-push fails', () => {
  const repo = makeRepo();
  try {
    const hooks = path.join(repo.root, 'hooks');
    fs.mkdirSync(hooks, { recursive: true });
    fs.writeFileSync(path.join(hooks, 'pre-push'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
    ticketStart({ cwd: repo.work, number: '274', slug: 'x' });
    fs.writeFileSync(path.join(repo.work, 'c.txt'), 'new\n');
    gitOrThrow(repo.work, ['add', 'c.txt']);
    const before = gitOrThrow(repo.remote, ['rev-parse', 'main']);
    assert.throws(() => ticketLand({ cwd: repo.work, number: '274', subject: 'Add c' }), /push origin main failed/);
    assert.equal(gitOrThrow(repo.remote, ['rev-parse', 'main']), before);
    assert.ok(git(repo.work, ['rev-parse', '--verify', '--quiet', 'refs/heads/ticket-274-x']).ok);
  } finally {
    repo.cleanup();
  }
});

test('ticket:land aborts before committing when check:changed fails, keeping branch and index', () => {
  const repo = makeRepo();
  try {
    ticketStart({ cwd: repo.work, number: '274', slug: 'x' });
    fs.writeFileSync(path.join(repo.work, 'c.txt'), 'new\n');
    gitOrThrow(repo.work, ['add', 'c.txt']);
    const head = gitOrThrow(repo.work, ['rev-parse', 'HEAD']);
    assert.throws(() => ticketLand({ cwd: repo.work, number: '274', subject: 'Add c', runCheck: () => ({ ok: false, failed: 'eslint' }) }), /check:changed failed/);
    assert.equal(gitOrThrow(repo.work, ['rev-parse', 'HEAD']), head);
    assert.equal(gitOrThrow(repo.work, ['rev-parse', '--abbrev-ref', 'HEAD']), 'ticket-274-x');
    assert.equal(gitOrThrow(repo.work, ['diff', '--cached', '--name-only']), 'c.txt');
  } finally {
    repo.cleanup();
  }
});
