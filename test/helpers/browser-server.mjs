// #88: what the browser tests share.
// - browserFile(): the file takes the serial lock, so only one browser test file of this checkout
//   has its dev server and Chrome up at a time (the rest of the suite stays parallel). The lock is
//   released when the file is done, and a lock whose holder died is taken over.
// - devServer(root): the site's dev server (`ewcms dev`, which builds its images first) on a free
//   port the OS picked (#127). It waits for the line that server prints itself, so it never
//   mistakes another server for it.
// - sharedBrowser(): one Chrome per test run. Under `bun test --parallel` each file is its own
//   process, so the first file starts a small keeper process that launches Chrome once; every
//   file connects to it and opens its own context or page. The keeper closes Chrome when the
//   run's process is gone.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { browserPath, checkBrowser, ensureBrowser } from '../../scripts/browser-path.mjs';

const self = fileURLToPath(import.meta.url);
const repo = path.resolve(self, '../../..');
/**
 * Stops a detached server and its children. process.kill(-pid) signals a process group, which
 * Windows does not have (#108): there, taskkill /T ends the whole tree.
 */
export function stopTree(pid) {
  try {
    if (process.platform === 'win32')
      spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(-pid, 'SIGTERM');
  } catch {
    // already gone
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
};

// ---- serial lock, per checkout ----
const lockDir = path.join(os.tmpdir(), `ewcms-browser-lock-${repo.replace(/[^a-zA-Z0-9]+/g, '_')}`);
let locked = false;

// #108: waiting for the lock gives up after this long, instead of waiting forever behind a
// hung browser test. (A test may shorten it with EWCMS_BROWSER_LOCK_WAIT_MS.)
const lockWaitMs = Number(process.env.EWCMS_BROWSER_LOCK_WAIT_MS) || 120000;

async function takeLock() {
  if (locked) return;
  const deadline = Date.now() + lockWaitMs;
  for (;;) {
    try {
      fs.mkdirSync(lockDir);
      fs.writeFileSync(path.join(lockDir, 'pid'), String(process.pid));
      locked = true;
      return;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    let holder;
    let age;
    try {
      holder = Number(fs.readFileSync(path.join(lockDir, 'pid'), 'utf8').trim() || 0);
      age = Date.now() - fs.statSync(lockDir).mtimeMs;
    } catch {
      continue; // released meanwhile
    }
    if (!holder) {
      // made, but its pid is not written yet (or its holder died before writing it)
      if (age > 10000) fs.rmSync(lockDir, { recursive: true, force: true });
      await sleep(50);
      continue;
    }
    if (!alive(holder)) {
      fs.rmSync(lockDir, { recursive: true, force: true });
      continue;
    }
    if (Date.now() > deadline)
      throw new Error(
        `waited ${Math.round(lockWaitMs / 1000)} s for the shared test browser, which test process ${holder} still holds; is that run hung?`,
      );
    await sleep(100);
  }
}

function releaseLock() {
  if (!locked) return;
  locked = false;
  fs.rmSync(lockDir, { recursive: true, force: true });
}

// ---- one Chrome per run ----
const keeperRun = process.argv[2] === '--keep-chrome' ? process.argv[3] : null;
const runPid = keeperRun ?? (process.env.BUN_TEST_WORKER_ID ? process.ppid : process.pid);
const runDir = path.join(os.tmpdir(), `ewcms-browser-run-${runPid}`);
let browser;

async function keepChrome(run, untilGone) {
  // `bun test` sends SIGTERM to the processes it started when a worker ends; ignoring it keeps
  // Chrome up for the next file. The keeper ends itself once the run's process is gone.
  for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, () => {});
  // Chrome itself, with a DevTools port, rather than Playwright's browser server: that server
  // closes Chrome when the client that started it is gone.
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ewcms-browser-profile-'));
  const exe = browserPath();
  const dir = untilGone ?? runDir;
  let startError;
  try {
    checkBrowser(exe);
  } catch (e) {
    startError = e.message;
  }
  const chrome = spawn(
    exe,
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  chrome.on('error', (e) => (startError = `browser did not start: ${exe}: ${e.message}`));
  chrome.on(
    'exit',
    (code) => (startError ??= `browser exited before it was ready (${code}): ${exe}`),
  );
  let port;
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 300 && !port; i++) {
    if (fs.existsSync(portFile)) {
      const n = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim();
      try {
        const v = await (await fetch(`http://127.0.0.1:${n}/json/version`)).json();
        port = v.webSocketDebuggerUrl;
      } catch {
        // not ready yet
      }
    }
    if (startError) break;
    if (!port) await sleep(100);
  }
  if (!port) {
    // #109: tell the waiting file at once, with the reason
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'error'), startError ?? `browser did not start: ${exe}`);
    chrome.kill('SIGTERM');
    fs.rmSync(profile, { recursive: true, force: true });
    process.exit(1);
  }
  fs.writeFileSync(path.join(dir, 'ws'), port);
  for (;;) {
    await sleep(300);
    if (untilGone ? !fs.existsSync(untilGone) : !alive(run)) break;
  }
  chrome.kill('SIGTERM');
  await sleep(300);
  fs.rmSync(profile, { recursive: true, force: true });
  fs.rmSync(untilGone ?? runDir, { recursive: true, force: true });
  process.exit(0);
}

async function sharedBrowser() {
  if (browser?.isConnected()) return browser;
  fs.mkdirSync(runDir, { recursive: true });
  const wsFile = path.join(runDir, 'ws');
  const errFile = path.join(runDir, 'error');
  // only one file starts the keeper
  let starter = false;
  try {
    fs.writeFileSync(path.join(runDir, 'keeper'), String(process.pid), { flag: 'wx' });
    starter = true;
    fs.rmSync(errFile, { force: true }); // left by an earlier run with the same pid
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
  if (starter) {
    // #118: the starter downloads the browser once when it is missing; the other files wait for
    // the address or the error like they do now
    let downloadError;
    try {
      await ensureBrowser();
    } catch (e) {
      downloadError = e.message;
    }
    if (downloadError) {
      fs.writeFileSync(errFile, downloadError);
    } else {
      const keeper = spawn(process.execPath, [self, '--keep-chrome', String(runPid)], {
        detached: true,
        stdio: 'ignore',
      });
      keeper.unref();
    }
  }
  for (let i = 0; i < 600; i++) {
    const ws = fs.existsSync(wsFile) ? fs.readFileSync(wsFile, 'utf8').trim() : '';
    if (ws) {
      browser = await chromium.connectOverCDP(ws);
      return browser;
    }
    if (fs.existsSync(errFile)) throw new Error(fs.readFileSync(errFile, 'utf8').trim());
    await sleep(100);
  }
  throw new Error('the shared Chrome did not start');
}

/** Call at the top of a browser test file: takes the serial lock until the file is done. */
export async function browserFile() {
  await takeLock();
}

/** The run's Chrome. Use browser.newContext()/newPage() and close those, never the browser. */
export { sharedBrowser };

/**
 * The port from the dev server's "Local: http://localhost:<port>/" line, or undefined. Colour
 * codes are stripped first: on Windows, Vite colours its output even when it is piped (#115).
 */
export function portFromOutput(out) {
  const plain = out.replace(new RegExp(`${String.fromCharCode(27)}[[0-9;]*m`, 'g'), '');
  return /Local:\s+http:\/\/localhost:(\d+)\//.exec(plain)?.[1];
}

/** A port the operating system says is free, on the address the dev server listens on. */
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/**
 * Starts `ewcms dev` on `root`. Returns { url, stop }. The port comes from the OS, not from
 * `--port auto` (a scan from 5300 that every mock, shot and test server shares): two servers
 * started together both took 5300, one on 127.0.0.1 and one on ::1, so the browser reached
 * whichever answered first, and ERR_CONNECTION_REFUSED when that one had stopped (#127).
 */
export async function devServer(root) {
  const port = await freePort();
  const dev = spawn('bun', ['bin/ewcms.mjs', 'dev', '--root', root, '--port', String(port)], {
    cwd: repo,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
    env: { ...process.env, NO_COLOR: '1' }, // #115: no colour codes around the URL
  });
  let out = '';
  dev.stdout.on('data', (d) => (out += d));
  dev.stderr.on('data', (d) => (out += d));
  let exited = false;
  dev.on('exit', () => (exited = true));
  const stop = () => stopTree(dev.pid);
  for (let i = 0; i < 600; i++) {
    if (portFromOutput(out) === String(port)) return { url: `http://localhost:${port}`, stop };
    if (exited) break;
    await sleep(100);
  }
  stop();
  throw new Error(`dev server did not start:\n${out}`);
}

// not in the keeper process, which is no test run (bun:test's afterAll throws there)
if (!(process.argv[1] && path.resolve(process.argv[1]) === self)) {
  // imported by a script (editor:shot's kept Chrome, #96) there is no test run to end
  let afterAll;
  try {
    ({ afterAll } = await import('bun:test'));
    afterAll(() => {});
  } catch {
    afterAll = undefined; // not a test run
  }
  afterAll?.(async () => {
    releaseLock();
    // never browser.close(): on a connected browser that closes the shared Chrome for every file
  });
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === self &&
  process.argv[2] === '--keep-chrome'
)
  await keepChrome(Number(process.argv[3]));

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === self &&
  process.argv[2] === '--keep-chrome-in'
)
  await keepChrome(0, process.argv[3]);

/**
 * A Chrome kept alive between runs of a script (#96: editor:shot), held by the same keeper and
 * recorded in `dir` (ws: its DevTools address, keeper: the keeper's pid). It ends when `dir` is
 * removed. Returns the address to connect to.
 */
export async function keptChrome(dir) {
  const wsFile = path.join(dir, 'ws');
  const errFile = path.join(dir, 'error');
  const read = () => (fs.existsSync(wsFile) ? fs.readFileSync(wsFile, 'utf8').trim() : '');
  if (!read()) {
    fs.rmSync(errFile, { force: true });
    fs.mkdirSync(dir, { recursive: true });
    const keeperFile = path.join(dir, 'keeper');
    let starter = false;
    try {
      fs.writeFileSync(keeperFile, '', { flag: 'wx' });
      starter = true;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      // a keeper that died before writing the address (killed, say): start a new one
      const pid = Number(fs.readFileSync(keeperFile, 'utf8').trim() || 0);
      if (pid && !alive(pid) && Date.now() - fs.statSync(keeperFile).mtimeMs > 1000) {
        fs.rmSync(keeperFile, { force: true });
        return keptChrome(dir);
      }
    }
    if (starter) {
      // #118: download the browser once when it is missing (shots keep this Chrome, #96)
      let downloadError;
      try {
        await ensureBrowser();
      } catch (e) {
        downloadError = e.message;
      }
      if (downloadError) {
        fs.writeFileSync(errFile, downloadError);
      } else {
        const keeper = spawn(process.execPath, [self, '--keep-chrome-in', dir], {
          detached: true,
          stdio: 'ignore',
        });
        keeper.unref();
        fs.writeFileSync(path.join(dir, 'keeper'), String(keeper.pid));
      }
    }
  }
  for (let i = 0; i < 600; i++) {
    if (read()) return read();
    if (fs.existsSync(errFile)) {
      const msg = fs.readFileSync(errFile, 'utf8').trim();
      fs.rmSync(dir, { recursive: true, force: true });
      throw new Error(msg);
    }
    await sleep(100);
  }
  throw new Error('the kept Chrome did not start');
}

/** Stops the Chrome kept in `dir`, if any, and removes `dir`. */
export async function stopKeptChrome(dir) {
  let pid;
  try {
    pid = Number(fs.readFileSync(path.join(dir, 'keeper'), 'utf8').trim() || 0);
  } catch {
    return;
  }
  fs.rmSync(dir, { recursive: true, force: true });
  for (let i = 0; pid && i < 50 && alive(pid); i++) await sleep(100);
  if (pid && alive(pid)) process.kill(pid, 'SIGKILL');
}
