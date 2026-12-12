/**
 * Screenshots with the Playwright library on its bundled Chromium (#30, #109): the one launch, wait
 * and capture that scripts/mock.mjs (sandbox mocks) and scripts/editor-shot.mjs (the real
 * editor) share.
 *
 * Both pages set a ready flag, `data-ready` on their root (src/editor/lib/page-ready.js): "ok"
 * once drawn with the fonts in, "failed" when they can't be shot. waitReady() waits for it while
 * the page is loading (a cold dev server that compiles for a minute is simply waited for), and
 * throws, naming the page's console errors, when nothing has loaded for a minute.
 * Browser: CHROME, else Playwright's bundled Chromium (scripts/browser-path.mjs).
 */
import { chromium } from 'playwright';
import { ensureBrowser } from './browser-path.mjs';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const READY = '[data-ready]';

/**
 * Chrome profiles. Chrome leaves temp folders in os.tmpdir() even when closed cleanly (the
 * com.google.Chrome.chrome_chrome_url_fetcher_.* folders), so every shot gives Chrome a profile
 * folder and a TMPDIR of its own, both inside one "shot root":
 *
 *   one-off shot   <tmp>/ewcms-once-XXXXXX/   removed when the shot closes; its pid is in
 *                                             the file pid inside it
 *   mockup job     <tmp>/ewcms-shot-job-<name>-<hash>/   kept and reused by every later shot until
 *                                                        `bun run shot:clean`
 *
 * A shot is part of the mockup job when it gets --keep-profile or the job root already exists.
 */
// Short names keep Chrome's connection file (<root>/t/org.chromium.Chromium.XXXXXX/SingletonSocket) under the socket path limit (108 characters on Linux, 104 on a Mac).
export const ONCE_PREFIX = 'ewcms-once-';
const OLD_ONCE_PREFIX = 'ewcms-shot-once-';
// One job folder per mockup copy or agent: named by EWCMS_SHOT_JOB, else by the folder the shot
// runs in (its standing clone), so two agents never share or delete each other's profile or tmp.
export const jobRoot = () => {
  const key = process.env.EWCMS_SHOT_JOB || fs.realpathSync(process.cwd());
  return path.join(os.tmpdir(), `ewcms-shot-job-${createHash('sha1').update(key).digest('hex').slice(0, 8)}`);
};

export const pidAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
};

/** One-off roots of shots whose process is gone (killed with SIGKILL, say). */
/** The one-off roots in os.tmpdir() whose shot is gone: [folder, name]. An old-style
 * ewcms-shot-once-<pid>-… root carries its pid in its name; a new one in its pid file. A new
 * root with no pid file is gone too. */
export function orphanRoots() {
  const found = [];
  for (const name of fs.readdirSync(os.tmpdir())) {
    const dir = path.join(os.tmpdir(), name);
    let pid;
    if (name.startsWith(OLD_ONCE_PREFIX)) pid = Number(name.slice(OLD_ONCE_PREFIX.length).split('-')[0]);
    else if (name.startsWith(ONCE_PREFIX)) {
      try {
        pid = Number(fs.readFileSync(path.join(dir, 'pid'), 'utf8'));
      } catch {
        pid = 0;
      }
    } else continue;
    if (!pid || !pidAlive(pid)) found.push([dir, name]);
  }
  return found;
}

function removeOrphanRoots() {
  for (const [dir] of orphanRoots()) fs.rmSync(dir, { recursive: true, force: true });
}

const rmAll = (dirs) => {
  for (const dir of dirs) fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
};

const openShots = new Set();
for (const [signal, code] of [
  ['SIGINT', 130],
  ['SIGTERM', 143],
  ['SIGHUP', 129],
])
  process.on(signal, () => {
    for (const shot of openShots) rmAll(shot.discard);
    process.exit(code);
  });

/** Open a headless Chrome page of `width`×`height` CSS px at `dpr` (1: normal resolution). */
export async function openShot({ width, height, dpr = 1, keepProfile = false, keepChrome = false }) {
  removeOrphanRoots();
  const job = jobRoot();
  const inJob = keepProfile || fs.existsSync(job);
  const root = inJob
    ? job
    : fs.mkdtempSync(path.join(os.tmpdir(), ONCE_PREFIX));
  if (!inJob) fs.writeFileSync(path.join(root, 'pid'), String(process.pid));
  const profile = path.join(root, 'profile');
  const tmp = path.join(root, 't');
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(profile, { recursive: true });
  fs.mkdirSync(tmp, { recursive: true });

  const shot = { discard: inJob ? [tmp] : [root] };
  openShots.add(shot);
  let context;
  let browser;
  const kept = path.join(root, 'chrome');
  try {
    if (keepChrome && inJob) {
      // a mockup job's Chrome stays up between runs (#96): connect to the kept one, or start it
      const { keptChrome } = await import('../test/helpers/browser-server.mjs');
      for (let attempt = 0; !browser && attempt < 2; attempt++) {
        try {
          browser = await chromium.connectOverCDP(await keptChrome(kept));
        } catch (err) {
          if (attempt) throw err;
          const { stopKeptChrome } = await import('../test/helpers/browser-server.mjs');
          await stopKeptChrome(kept); // gone or stale: start a new one
        }
      }
      // a fresh context per run: nothing from the run before carries over
      context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr });
    } else
      context = await chromium.launchPersistentContext(profile, {
        headless: true,
        executablePath: await ensureBrowser(), // #118: downloads it when missing
        viewport: { width, height },
        deviceScaleFactor: dpr,
        artifactsDir: tmp,
        env: { ...process.env, TMPDIR: tmp, TMP: tmp, TEMP: tmp },
      });
  } catch (err) {
    openShots.delete(shot);
    rmAll(shot.discard);
    throw err;
  }
  const page = (browser ? null : context.pages()[0]) || (await context.newPage());
  watchPage(page);
  let closing;
  const close = () =>
    (closing ??= (async () => {
      await context.close().catch(() => {});
      openShots.delete(shot);
      rmAll(shot.discard);
    })());
  return {
    page,
    /** Resize the viewport (CSS px). */
    viewport: (w, h) => page.setViewportSize({ width: w, height: h }),
    /** A PNG of the viewport, or of `clip` ({ x, y, width, height }, CSS px), into `out`. */
    png: (out, clip) => page.screenshot({ path: out, ...(clip ? { clip } : {}) }),
    close,
  };
}

/**
 * What the page does while it loads: requests in flight, the time of the last request or
 * answer, and its console errors, so a page that never sets its ready flag can be told from one
 * that is still compiling.
 */
const activity = new WeakMap();
function watchPage(page) {
  let a = activity.get(page);
  if (a) return a;
  a = { inflight: 0, last: Date.now(), notes: [] };
  activity.set(page, a);
  const touch = (delta) => () => {
    a.inflight = Math.max(0, a.inflight + delta);
    a.last = Date.now();
  };
  page.on('request', touch(1));
  page.on('requestfinished', touch(-1));
  page.on('requestfailed', (req) => {
    touch(-1)();
    a.notes.push(`request failed: ${req.url()} (${req.failure()?.errorText})`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) a.notes.push(`HTTP ${res.status()}: ${res.url()}`);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') a.notes.push(`console error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => a.notes.push(`page error: ${err.message}`));
  return a;
}

/** How long a page may sit with nothing loading and no ready flag before waitReady gives up. */
export const IDLE_MS = 60000;

/** Rejects with what the page did when nothing has loaded for `idleMs`; `stop()` ends the watch. */
function idleWatch(page, idleMs) {
  const a = watchPage(page);
  a.last = Date.now(); // the wait starts now, not at the page's last request
  let timer;
  const promise = new Promise((_, reject) => {
    timer = setInterval(
      () => {
        if (a.inflight > 0 || Date.now() - a.last < idleMs) return;
        const notes = a.notes.length ? a.notes.slice(-10).join('\n  ') : 'no console errors or failed requests';
        reject(
          new Error(
            `The editor never set its ready flag: ${page.url()} loaded nothing for ${Math.round(idleMs / 1000)} s.\n  ${notes}`,
          ),
        );
      },
      Math.min(1000, Math.max(50, idleMs / 4)),
    );
  });
  promise.catch(() => {}); // a rejection after stop() is not an error
  return { promise, stop: () => clearInterval(timer) };
}

/**
 * Resolves when the page's ready flag is set: 'ok', or 'failed' with its reason. `failed` is
 * also a page that drew but shows "Failed to fetch" (a part of it didn't load). No time limit
 * on a page that is still loading (a cold dev server that compiles for a minute is waited for);
 * a page with nothing loading for `idleMs` and still no flag throws, naming its console errors
 * and failed requests.
 */
export async function waitReady(page, { idleMs = Number(process.env.EWCMS_SHOT_IDLE_MS) || IDLE_MS } = {}) {
  const idle = idleWatch(page, idleMs);
  try {
    return await Promise.race([waitFlag(page), idle.promise]);
  } finally {
    idle.stop();
  }
}

async function waitFlag(page) {
  for (;;) {
    try {
      const flag = await page.waitForSelector(READY, { state: 'attached', timeout: 0 });
      const state = await flag.getAttribute('data-ready');
      // taken away again meanwhile (the preview loads a page): wait for it to come back
      if (!state) continue;
      if (state === 'failed')
        return { state, error: (await flag.getAttribute('data-ready-error')) || 'failed' };
      const text = await page.evaluate(() => {
        let text = globalThis.document.body?.innerText || '';
        for (const frame of globalThis.document.querySelectorAll('iframe')) {
          try {
            text += ' ' + (frame.contentDocument?.body?.innerText || '');
          } catch {
            /* another origin */
          }
        }
        return text;
      });
      if (text.includes('Failed to fetch')) return { state: 'failed', error: 'Failed to fetch' };
      return { state: 'ok' };
    } catch (err) {
      // the page navigated while waiting (Vite reloading a cold page): wait in the new one
      if (!/navigation|context was destroyed|detached/i.test(String(err?.message))) throw err;
    }
  }
}

/**
 * After a click step: have the page check its ready flag again (fonts, running animations),
 * then wait for it.
 */
export async function recheckReady(page) {
  await page.evaluate(() => globalThis.window.__ewcmsReady?.check()).catch(() => {}); // navigated meanwhile: the new page sets its own flag
  return waitReady(page);
}

/**
 * A positive number from a flag (`--width 1440`). Throws a clear message when the value is
 * missing, another flag, or not a positive number.
 */
export function numberArg(flag, value) {
  const n = Number(value);
  if (value === undefined || String(value).startsWith('--') || !Number.isFinite(n) || n <= 0)
    throw new Error(
      `${flag} needs a positive number${value === undefined ? '' : `, got "${value}"`}`,
    );
  return n;
}

/** The value after a flag that takes text (`--out file.png`, `--click "<selector>"`). */
export function textArg(flag, value) {
  if (value === undefined) throw new Error(`${flag} needs a value`);
  return value;
}

/**
 * The preview iframe of the real editor (src/editor/svelte/shell/App.svelte, class "app__frame").
 */
export const PREVIEW_FRAME = 'iframe.app__frame';

/**
 * A preview target: a bare widget id (`wdg-ab7l`) or section id (`sec-…`) is its marker in the
 * preview; anything else is a CSS selector inside the preview.
 */
export function previewSelector(target) {
  if (/^wdg-[\w-]+$/.test(target)) return `[data-widget="${target}"]`;
  if (/^sec-[\w-]+$/.test(target)) return `[data-sec="${target}"]`;
  return target;
}

/**
 * Click (or double-click: a double-click on a widget opens its popup) an element inside the
 * editor's preview iframe. The click is a real mouse click at the element's centre, so the
 * preview's own pointer handling selects the widget as a user's click would.
 */
export async function clickInPreview(page, target, { double = false } = {}) {
  const locator = page.frameLocator(PREVIEW_FRAME).locator(previewSelector(target)).first();
  if (double) await locator.dblclick();
  else await locator.click();
}
