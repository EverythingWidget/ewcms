// #66: the (i) next to the Sources window's "4 sources" count opened its note under the window
// (a popover was moved to <body>, and a dialog <dialog> is in the top layer, above the body).
// In a real browser, on a copy of fixture site-b: clicking (i) opens the note on top of the
// window, and Esc closes the note and leaves the window open.
/* global document */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { chromium } from 'playwright-core';

const PORT = 5393;
// a copy of site-b: the dev server rewrites .generated/media.json, and a shared fixture
// emptied under the other tests makes them fail
// (inside node_modules: gitignored, and the site's own widgets resolve the ewcms package from there)
const root = mkdtempSync(new URL('../node_modules/.ewcms-66-', import.meta.url).pathname);
cpSync(new URL('../test/fixtures/site-b/', import.meta.url).pathname, root, { recursive: true });
const dev = spawn(
  'bun',
  ['bin/ewcms.mjs', 'dev', '--root', root, '--port', String(PORT)],
  { cwd: new URL('..', import.meta.url).pathname, stdio: 'ignore', detached: true },
);
after(() => {
  try {
    process.kill(-dev.pid);
  } catch {
    // already gone
  }
  rmSync(root, { recursive: true, force: true });
});

async function up() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`http://localhost:${PORT}/?edit`)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('dev server did not start');
}

test('Sources window: the (i) note opens above the window and Esc closes it', { timeout: 90000 }, async () => {
  await up();
  const browser = await chromium.launch({
    ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(`http://localhost:${PORT}/?edit`);
    await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
    await p.evaluate(() => {
      const main = [...document.scripts].map((s) => s.src).find((s) => s.endsWith('/src/editor/main.js'));
      return import(main.replace(/main\.js$/, 'svelte/dialogs/dialogs.svelte.js')).then((m) => m.openSources({}));
    });
    const info = p.locator('dialog.sources-dialog [aria-label="About Sources"]');
    await info.waitFor();
    await info.click();
    const pop = p.locator('.popover');
    await pop.waitFor();
    // the note is on top of the window (not under it), and Esc closes it, not the window
    const onTop = await p.evaluate(() => {
      const note = document.querySelector('.popover');
      const r = note.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!hit && note.contains(hit);
    });
    assert.equal(onTop, true, 'the note is covered by the window');
    await p.keyboard.press('Escape');
    await pop.waitFor({ state: 'detached' });
    assert.equal(await p.locator('dialog.sources-dialog').isVisible(), true, 'the window stays open');
  } finally {
    await browser.close();
  }
});
