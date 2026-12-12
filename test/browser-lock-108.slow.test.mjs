// covers: test/helpers/browser-server.mjs, scripts/browser-path.mjs
// #108: a browser test that can't get the shared browser's lock within the limit fails with a
// clear message instead of hanging, and a lock left by a test process that no longer runs is cleared.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const helper = fileURLToPath(new URL('./helpers/browser-server.mjs', import.meta.url));
const lockDir = path.join(os.tmpdir(), `ewcms-browser-lock-${repo.replace(/[^a-zA-Z0-9]+/g, '_')}`);

// a process that takes the lock, as a browser test file does
const taker = () =>
  spawnSync(
    'bun',
    ['-e', `const m = await import(${JSON.stringify(helper)}); await m.browserFile();`],
    {
      cwd: repo,
      encoding: 'utf8',
      timeout: 30000,
      env: { ...process.env, EWCMS_BROWSER_LOCK_WAIT_MS: '1500' },
    },
  );

// In a parallel run other browser test files hold the real lock too: plant the test's lock only
// once the lock is free, so those files don't decide the result.
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};
async function plantLock(pid) {
  const end = Date.now() + 90000;
  for (;;) {
    clearDeadLock();
    try {
      fs.mkdirSync(lockDir);
      break;
    } catch (e) {
      if (e.code !== 'EEXIST' || Date.now() > end) throw e;
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  fs.writeFileSync(path.join(lockDir, 'pid'), String(pid));
}

// a lock left by a process that is gone is removed; one a live test holds is left alone
function clearDeadLock() {
  try {
    const holder = Number(fs.readFileSync(path.join(lockDir, 'pid'), 'utf8').trim() || 0);
    process.kill(holder, 0);
  } catch (e) {
    if (e.code !== 'EPERM') fs.rmSync(lockDir, { recursive: true, force: true });
  }
}

test(
  'a browser test that cannot get the shared browser within the limit fails with a clear message',
  { timeout: 60000 },
  async () => {
    // this process holds the lock, as a hung browser test would
    await plantLock(process.pid);
    try {
      const started = Date.now();
      const r = taker();
      const out = r.stdout + r.stderr;
      assert.notEqual(r.status, 0, out);
      assert.match(out, /waited .* for the shared test browser/);
      assert.ok(Date.now() - started < 20000, 'it gave up instead of waiting');
    } finally {
      fs.rmSync(lockDir, { recursive: true, force: true });
    }
  },
);

test(
  'a lock left by a test process that no longer runs is cleared',
  { timeout: 60000 },
  async () => {
    const gone = spawn('bun', ['-e', ''], { stdio: 'ignore' });
    await new Promise((r) => gone.on('exit', r));
    await plantLock(gone.pid);
    try {
      const r = taker();
      const out = r.stdout + r.stderr;
      // cleared: the taker got the lock, or another live browser test file took it meanwhile
      const holder = () => {
        try {
          return Number(fs.readFileSync(path.join(lockDir, 'pid'), 'utf8').trim() || 0);
        } catch {
          return 0;
        }
      };
      const h = holder();
      assert.ok(
        r.status === 0 || (h && h !== gone.pid && alive(h)),
        `the lock of the gone process ${gone.pid} was not cleared (holder now ${h}):
${out}`,
      );
    } finally {
      fs.rmSync(lockDir, { recursive: true, force: true });
    }
  },
);
