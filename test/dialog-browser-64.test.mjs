// #64: the Dialog in a real browser, on a copy of the default site (no site name: the first-run
// window opens). Its size, its × , the focus on open, and Esc / a click outside / the × closing it.
/* global document */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const PORT = 5392;
const root = mkdtempSync(join(tmpdir(), 'ewcms-64-'));
cpSync(new URL('../default-site/', import.meta.url).pathname, root, { recursive: true });
const dev = spawn('bun', ['bin/ewcms.mjs', 'dev', '--root', root, '--port', String(PORT)], {
  cwd: new URL('..', import.meta.url).pathname,
  stdio: 'ignore',
  detached: true,
});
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

test('first-run window: S is 400px wide, has a ×, focuses its first field; Esc, a click outside and the × close it', { timeout: 90000 }, async () => {
  await up();
  const browser = await chromium.launch({
    ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const open = async () => {
      await p.goto(`http://localhost:${PORT}/?edit`);
      const dlg = p.locator('dialog.first-run-dialog');
      await dlg.waitFor({ state: 'visible' });
      return dlg;
    };
    const dlg = await open();
    assert.equal(await dlg.getAttribute('aria-label'), 'Your new site');
    assert.equal((await dlg.boundingBox()).width, 400);
    assert.ok(await dlg.getByRole('button', { name: 'Close' }).isVisible());
    const focused = await p.evaluate(() => document.activeElement?.closest('dialog') && document.activeElement.tagName);
    assert.equal(focused, 'INPUT', 'the focus is in the first field, not on the ×');
    await p.keyboard.press('Escape');
    await dlg.waitFor({ state: 'hidden' });
    await (await open()).waitFor();
    await p.mouse.click(4, 4);
    await dlg.waitFor({ state: 'hidden' });
    await open();
    await dlg.getByRole('button', { name: 'Close' }).click();
    await dlg.waitFor({ state: 'hidden' });
  } finally {
    await browser.close();
  }
});
