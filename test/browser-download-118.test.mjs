// covers: scripts/browser-path.mjs
// #118: tests and shots download Playwright's Chromium themselves when it is missing (bun install
// skipped postinstall). A fake installer stands in for the download; nothing is downloaded here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const mod = new URL('../scripts/browser-path.mjs', import.meta.url).href;

/** Calls ensureBrowser() in a fresh process whose Playwright browsers folder is an empty temp
 * folder. The fake installer appends a line to a calls file and, unless it fails, writes the
 * browser file where Playwright looks for it. */
function ensure({ chrome, fail = false, present = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ewcms-118-'));
  const calls = path.join(dir, 'calls');
  const env = { ...process.env, PLAYWRIGHT_BROWSERS_PATH: path.join(dir, 'browsers') };
  delete env.CHROME;
  if (chrome) env.CHROME = chrome;
  const code = `
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { chromium } = await import('playwright');
    const { ensureBrowser } = await import(${JSON.stringify(mod)});
    const exe = chromium.executablePath();
    const put = () => { fs.mkdirSync(path.dirname(exe), { recursive: true }); fs.writeFileSync(exe, ''); };
    if (${present}) put();
    const install = async () => {
      fs.appendFileSync(${JSON.stringify(calls)}, 'install\\n');
      if (${fail}) throw new Error('getaddrinfo ENOTFOUND cdn.playwright.dev');
      put();
    };
    try {
      const p = await ensureBrowser({ install });
      console.log(JSON.stringify({ path: p, exists: fs.existsSync(p) }));
    } catch (e) {
      console.log(JSON.stringify({ error: e.message }));
    }`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd: repo,
    env,
    encoding: 'utf8',
  });
  let out;
  try {
    out = JSON.parse(r.stdout.trim().split('\n').pop());
  } catch {
    out = { error: `no result: ${r.stdout} ${r.stderr}` };
  }
  const n = fs.existsSync(calls) ? fs.readFileSync(calls, 'utf8').trim().split('\n').length : 0;
  fs.rmSync(dir, { recursive: true, force: true });
  return { ...out, installs: n, stderr: r.stderr };
}

test('#118: when the browser is missing, ensureBrowser runs the installer once and returns a path that exists', () => {
  const r = ensure();
  assert.equal(r.error, undefined, r.stderr);
  assert.equal(r.installs, 1);
  assert.equal(r.exists, true);
});

test('#118: when the browser is already there, ensureBrowser does not run the installer', () => {
  const r = ensure({ present: true });
  assert.equal(r.error, undefined, r.stderr);
  assert.equal(r.installs, 0);
  assert.equal(r.exists, true);
});

test('#118: when CHROME is set, ensureBrowser never runs the installer, even if the browser is missing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ewcms-118-chrome-'));
  const chrome = path.join(dir, 'my-chrome');
  fs.writeFileSync(chrome, '');
  const r = ensure({ chrome });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(r.error, undefined, r.stderr);
  assert.equal(r.path, chrome);
  assert.equal(r.installs, 0);
  const missing = ensure({ chrome: path.join(os.tmpdir(), 'ewcms-118-no-such-chrome') });
  assert.equal(missing.installs, 0);
});

test('#118: when the download fails, the error says it could not download the browser and gives the command', () => {
  const r = ensure({ fail: true });
  assert.ok(r.error, 'ensureBrowser fails');
  assert.match(r.error, /could not download the browser/);
  assert.match(r.error, /ENOTFOUND/);
  assert.match(r.error, /bunx playwright install chromium/);
  assert.equal(r.installs, 1);
});

// #119: the download runs Playwright's CLI, which can be installed in a folder above the repo (as
// on Eeliya's PC). The CLI is found with the same lookup imports use.
import { playwrightCli } from '../scripts/browser-path.mjs';

test('#119: the Playwright CLI lookup finds a CLI file that exists', () => {
  const cli = playwrightCli();
  assert.equal(fs.existsSync(cli), true, `CLI not found: ${cli}`);
});

test('#119: the Playwright CLI lookup finds the CLI when Playwright is installed above the repo', () => {
  // A copy of the repo's scripts folder in a folder with no node_modules of its own, and
  // Playwright one folder up.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ewcms-119-'));
  fs.mkdirSync(path.join(dir, 'node_modules'));
  for (const pkg of ['playwright', 'playwright-core']) {
    const src = path.join(repo, 'node_modules', pkg);
    if (fs.existsSync(src))
      fs.symlinkSync(fs.realpathSync(src), path.join(dir, 'node_modules', pkg), 'junction');
  }
  fs.mkdirSync(path.join(dir, 'repo', 'scripts'), { recursive: true });
  const copy = path.join(dir, 'repo', 'scripts', 'browser-path.mjs');
  fs.copyFileSync(path.join(repo, 'scripts', 'browser-path.mjs'), copy);
  const r = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', `const m = await import(${JSON.stringify(new URL(`file://${copy}`).href)}); console.log(m.playwrightCli());`],
    { cwd: path.join(dir, 'repo'), encoding: 'utf8' },
  );
  const cli = r.stdout.trim();
  const ok = r.status === 0 && !!cli && fs.existsSync(cli);
  const real = ok ? fs.realpathSync(cli) : '';
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(ok, true, `CLI not found: ${cli} ${r.stderr}`);
  assert.equal(real, fs.realpathSync(path.join(repo, 'node_modules', 'playwright', 'cli.js')));
});
