/**
 * Screenshot editor UI mocks (src/editor/sandbox/mocks/<name>.svelte or .html, src/editor/sandbox/MOCKUP-PROTOCOL.md):
 *
 *   bun run mock -- <name> [<name> ...] [--width N] [--out path] [--bare] [--scrollbars]
 *                  [--variant name] [--dpr 1] [--keep-profile]
 *
 * One name: <MOCK_DIR>/<name>.png (MOCK_DIR: default ../mocks, next to the checkout). Several:
 * stacked with their names in one PNG (<MOCK_DIR>/<first>+N.png, or --out). It reuses the dev server on MOCK_PORT (mock-api.mjs MOCK_PORT, 5199) or
 * starts one (left running for the next call), opens it in headless Chrome through the
 * Playwright library (scripts/shot.mjs; CHROME, else Playwright's bundled Chromium), waits for the
 * mock's ready flag (#sandbox[data-ready], src/editor/lib/page-ready.js) and prints the PNG's path.
 * Scrollbars are hidden (they take no room) unless --scrollbars, or the mock exports
 * `scrollbars = true` from its <script module> (src/editor/sandbox/main.js). A mock that exports
 * `variants` ([{ name, props }]) gets one PNG per variant (<name>-<variant>.png), or only
 * --variant's.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, openSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { numberArg, openShot, textArg, waitReady } from './shot.mjs';
import { loadState } from '../src/editor/sandbox/kit/ready.js';
import { dirname, join, resolve } from 'node:path';
import { enginePath, mockSite } from '../src/cli/engine.mjs';
import { MOCKS_DIR, MOCK_PORT, PID_FILE } from '../src/editor/sandbox/mock-api.mjs';
import { variantFile } from '../src/editor/sandbox/kit/variants.js';
import { POPUP_RECTS, withPopups } from '../src/editor/sandbox/kit/popups.js';

const USAGE =
  'usage: bun run mock -- <name> [<name> ...] [--width N] [--out path] [--bare] [--scrollbars] [--variant name] [--dpr 1] [--keep-profile]';
const args = process.argv.slice(2);
const names = [];
const opt = {
  width: 0,
  out: '',
  bare: false,
  scrollbars: false,
  variant: '',
  dpr: 1,
  keepProfile: false,
};
try {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--width') opt.width = numberArg(args[i], args[++i]);
    else if (args[i] === '--out') opt.out = textArg(args[i], args[++i]);
    else if (args[i] === '--bare') opt.bare = true;
    else if (args[i] === '--scrollbars') opt.scrollbars = true;
    else if (args[i] === '--variant') opt.variant = textArg(args[i], args[++i]);
    else if (args[i] === '--dpr') opt.dpr = numberArg(args[i], args[++i]);
    else if (args[i] === '--keep-profile') opt.keepProfile = true;
    else if (args[i].startsWith('--')) {
      console.error(`unknown option ${args[i]}\n${USAGE}`);
      process.exit(1);
    } else names.push(args[i]);
  }
  if (!names.length) {
    console.error(USAGE);
    process.exit(1);
  }
} catch (err) {
  console.error(`mock: ${err.message}`);
  process.exit(1);
}
for (const n of names)
  if (
    n !== 'kit-demo' &&
    !['svelte', 'html'].some((x) => existsSync(join(MOCKS_DIR, `${n}.${x}`)))
  ) {
    console.error(`No mock src/editor/sandbox/mocks/${n}.svelte (or .html)`);
    process.exit(1);
  }

const port = Number(process.env.MOCK_PORT || MOCK_PORT);
const base = `http://localhost:${port}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const up = () =>
  fetch(`${base}/sandbox/`)
    .then((r) => r.ok)
    .catch(() => false);

// the dev server: reuse it, or start one in the background (it stays up for the next mock)
if (!(await up())) {
  const log = openSync(join(tmpdir(), `mock-vite-${port}.log`), 'a');
  // node + the engine's CLI (no npx, no shell): the same on Windows. The site: engine.mjs mockSite
  const site = mockSite();
  const cli = enginePath('src', 'cli', 'bin.mjs');
  const server = spawn(process.execPath, [cli, 'dev', '--port', String(port), '--no-images'], {
    cwd: site,
    detached: true,
    stdio: ['ignore', log, log],
  });
  server.unref();
  // its PID, so it can be stopped by PID later (never a broad pkill/killall)
  writeFileSync(PID_FILE, `${server.pid}\n`);
  console.error(`(mock: started the dev server on port ${port}, PID ${server.pid} in ${PID_FILE})`);
  for (let i = 0; i < 100 && !(await up()); i++) await sleep(200);
  if (!(await up())) throw new Error(`The dev server didn't start on port ${port}`);
}

const VIEW = { width: 1200, height: 1600 };
const shot = await openShot({
  width: VIEW.width,
  height: VIEW.height,
  dpr: opt.dpr,
  keepProfile: opt.keepProfile,
});
const { page } = shot;
try {
  const evaluate = (expression) => page.evaluate(expression);
  const q = new URLSearchParams({ mock: names.join(','), shot: '1' });
  if (opt.width) q.set('width', String(opt.width));
  if (opt.bare) q.set('bare', '1');
  if (opt.scrollbars) q.set('scrollbars', '1');
  if (opt.variant) q.set('variant', opt.variant);
  // The ready flag (#sandbox[data-ready]) says when the mock is drawn, with no time limit: a
  // cold dev server that compiles for a while is simply waited for. "failed" (the mock's own
  // error, e.g. a cold server's "Failed to fetch dynamically imported module", or "Failed to
  // fetch" shown in the drawn mock) means load it again.
  const load = async (url) => {
    await shot.viewport(VIEW.width, VIEW.height);
    await page.goto(url, { waitUntil: 'commit' });
    const r = await waitReady(page);
    return loadState({
      ready: r.state,
      error: r.error,
      text: await page
        .locator('#sandbox')
        .innerText()
        .catch(() => ''),
    });
  };
  const open = async (url) => {
    for (let attempt = 1; ; attempt++) {
      const state = await load(url);
      if (state === 'ok') return;
      if (attempt === 4) throw new Error(`The mock didn't load: ${state}`);
      console.error(`(mock: ${state.split('\n')[0]}; loading again)`);
      await sleep(1000 * attempt);
    }
  };
  // everything drawn, also what reaches out of the panel (an open menu) and an open Popover or
  // Dropdown (portalled to body: src/editor/sandbox/kit/popups.js); with none open, the same area as ever
  const measure = async () => withPopups(await measureRoot(), await evaluate(POPUP_RECTS));
  const measureRoot = () =>
    evaluate(`(() => {
    const root = document.getElementById('sandbox');
    const r = root.getBoundingClientRect();
    let right = r.right, bottom = r.bottom;
    // what shows of it: cut by the boxes that clip it (a scroll area's rows below its edge
    // don't count; an open menu reaching out of the panel does)
    const clips = (el) => getComputedStyle(el).overflow !== 'visible';
    for (const el of root.querySelectorAll('*')) {
      const b = el.getBoundingClientRect();
      let r2 = b.right, b2 = b.bottom;
      for (let up = el.parentElement; up && up !== root; up = up.parentElement)
        if (clips(up)) {
          const c = up.getBoundingClientRect();
          r2 = Math.min(r2, c.right);
          b2 = Math.min(b2, c.bottom);
        }
      if (b.width && b.height && r2 > b.left && b2 > b.top) {
        right = Math.max(right, r2);
        bottom = Math.max(bottom, b2);
      }
    }
    return { x: r.left, y: r.top, width: right - r.left + 16, height: bottom - r.top + 16 };
  })()`);
  /** The page open now, drawn, into `out`. */
  const shoot = async (out) => {
    let box = await measure();
    // a mock bigger than the viewport: the viewport grows to hold it (a capture beyond the
    // viewport would drop the scrollbars), then it is measured again
    const width = Math.ceil(box.x + box.width);
    const height = Math.ceil(box.y + box.height);
    if (width > VIEW.width || height > VIEW.height) {
      await shot.viewport(Math.max(VIEW.width, width), Math.max(VIEW.height, height));
      box = await measure();
    }
    // fonts again, and running animations done, just before the shot: the page may have drawn
    // more since it got ready (the page's own check, lib/page-ready.js)
    await page.evaluate(() => globalThis.window.__ewcmsReady?.check());
    await waitReady(page);
    mkdirSync(dirname(out), { recursive: true });
    await shot.png(out, box);
    console.log(out);
  };
  const url = `${base}/sandbox/?${q}`;
  await open(url);
  // where the PNG goes: --out, else $MOCK_DIR/<name>.png (several: <first>+N); a variant's
  // gets "-<variant>" before .png
  const dir = process.env.MOCK_DIR || resolve('..', 'mocks');
  const first = `${names[0]}${names.length > 1 ? `+${names.length - 1}` : ''}`;
  const outOf = (variant) => {
    const file = resolve(opt.out || `${dir}/${first}.png`);
    return variantFile(file, variant);
  };
  // one mock with variants (its variants export) and no --variant: one PNG per variant
  const variants =
    names.length === 1 && !opt.variant
      ? await evaluate(`(window.__mockVariants || {})[${JSON.stringify(names[0])}] || []`)
      : [];
  if (!variants.length) await shoot(outOf(opt.variant));
  for (const v of variants) {
    q.set('variant', v);
    await open(`${base}/sandbox/?${q}`);
    await shoot(outOf(v));
  }
} finally {
  await shot.close();
}
