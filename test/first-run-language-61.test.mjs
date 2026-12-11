// #61 (F1): in the first-run dialog "Your new site", the Language dropdown's last options
// ("Nederlands" and below) were covered by the dialog: the popover was moved to <body>, and a
// dialog <dialog> is in the top layer, above the body. In a real browser, on a copy of the
// default site (no site name: the first-run dialog opens): what a click on each option lands on.
/* global document */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const PORT = 5391;
const root = mkdtempSync(join(tmpdir(), 'ewcms-61-'));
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

test('first-run dialog: every Language option, "Nederlands" too, takes the click', { timeout: 60000 }, async () => {
  await up();
  const browser = await chromium.launch({
    ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    await p.goto(`http://localhost:${PORT}/?edit`);
    const dlg = p.locator('dialog.first-run-dialog');
    await dlg.waitFor({ state: 'visible' });
    await dlg.getByRole('combobox').first().click();
    await p.locator('.popover [role=option]').first().waitFor();
    const hits = await p.evaluate(() => {
      const pop = document.querySelector('.popover');
      return [...pop.querySelectorAll('[role=option]')].map((o) => {
        const r = o.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return [o.textContent.trim(), !!hit && pop.contains(hit)];
      });
    });
    assert.ok(hits.some(([t]) => /Nederlands/.test(t)), JSON.stringify(hits));
    assert.deepEqual(
      hits.filter(([, ok]) => !ok),
      [],
      'options covered by the dialog',
    );
  } finally {
    await browser.close();
  }
});
