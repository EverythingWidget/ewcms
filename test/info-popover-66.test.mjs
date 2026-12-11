// #66: the (i) next to the Sources window's "4 sources" count opened its note under the window
// (a popover was moved to <body>, and a dialog <dialog> is in the top layer, above the body),
// and sat 4px from the text on InfoHelp's own margin. In a real browser, on a copy of fixture site-b:
// the topmost element at the note's centre is the note, and the count spaces its (i) with 8px.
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

test('Sources window: the (i) note opens above the window and sits 8px from the count', { timeout: 90000 }, async () => {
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
    const seen = await p.evaluate(() => {
      const note = document.querySelector('.popover');
      const r = note.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const i = document.querySelector('dialog.sources-dialog [aria-label="About Sources"]');
      const text = [...i.parentElement.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
      const range = document.createRange();
      range.selectNodeContents(text);
      return {
        onTop: !!hit && note.contains(hit),
        gap: Math.round(i.getBoundingClientRect().left - range.getBoundingClientRect().right),
      };
    });
    assert.equal(seen.onTop, true, 'the note is covered by the window');
    assert.equal(seen.gap, 8);
  } finally {
    await browser.close();
  }
});

test('Layout tab: the Hint (i) and a field label (i) sit 8px from their text, spaced by their row', { timeout: 90000 }, async () => {
  await up();
  const browser = await chromium.launch({
    ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await p.goto(`http://localhost:${PORT}/?edit`);
    await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
    await p.getByText('Edit', { exact: true }).click();
    const frame = p.frameLocator('iframe[title="Site preview"]');
    await frame.locator('[data-widget].wgt--text').first().click();
    await p.locator('button[aria-label="Widget settings of Text"]').click();
    await p.getByRole('tab', { name: 'Layout' }).click();
    await p.locator('[aria-label="About links"]').waitFor();
    const gaps = await p.evaluate(() =>
      ['About links', 'About Placement'].map((label) => {
        const i = [...document.querySelectorAll(`[aria-label="${label}"]`)].find((e) => e.offsetParent);
        const prevs = [];
        for (let n = i.previousSibling; n; n = n.previousSibling) prevs.unshift(n);
        const range = document.createRange();
        range.setStartBefore(prevs[0]);
        range.setEndAfter(prevs[prevs.length - 1]);
        return Math.round(i.getBoundingClientRect().left - range.getBoundingClientRect().right);
      }),
    );
    assert.deepEqual(gaps, [8, 8]);
  } finally {
    await browser.close();
  }
});
