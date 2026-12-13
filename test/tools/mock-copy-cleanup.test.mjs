// #142: the mock-tooling tests remove their /tmp/mock-copy-* clones when each test ends, and tempDir removes its own prefix's folders older than a day (left by a killed run).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { tempDir } from '../helpers/temp-dir.mjs';

const root = path.resolve(import.meta.dirname, '../..');
const worlds = /standing clone|two standing clones|not a git clone|--patch (prints|refuses)/;
const copies = () => fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('mock-copy-')).sort();

function runMockTooling() {
  const before = copies();
  // a git hook (pre-push) sets GIT_DIR etc. for its own repo: drop them for the child run
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const r = spawnSync('bun', ['test', './test/tools/mock-tooling.test.mjs', '-t', worlds.source], {
    cwd: root,
    encoding: 'utf8',
    env,
  });
  return { status: r.status, out: r.stdout + r.stderr, added: copies().filter((n) => !before.includes(n)) };
}

test('after the mock:copy tests run, no new /tmp/mock-copy-* folder is left', () => {
  const r = runMockTooling();
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /^\s*6 pass$/m);
  assert.deepEqual(r.added, []);
});

test('tempDir removes folders with its own prefix older than a day, and keeps newer ones and other prefixes', () => {
  const old = fs.mkdtempSync(path.join(os.tmpdir(), 'temp-dir-sweep-'));
  const young = fs.mkdtempSync(path.join(os.tmpdir(), 'temp-dir-sweep-'));
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'temp-dir-other-'));
  const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  fs.utimesSync(old, twoDaysAgo, twoDaysAgo);
  fs.utimesSync(other, twoDaysAgo, twoDaysAgo);
  try {
    tempDir('temp-dir-sweep-');
    assert.equal(fs.existsSync(old), false, 'older than a day: removed');
    assert.equal(fs.existsSync(young), true, 'newer than a day: kept');
    assert.equal(fs.existsSync(other), true, 'another prefix: kept');
  } finally {
    for (const d of [old, young, other]) fs.rmSync(d, { recursive: true, force: true });
  }
});
