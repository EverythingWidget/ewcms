// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, test/fixtures/site-b/
/* global document */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { browserFile, devServer, sharedBrowser } from './helpers/browser-server.mjs';
import { fileURLToPath } from 'node:url';

await browserFile();
const root = mkdtempSync(fileURLToPath(new URL('../node_modules/.ewcms-66-', import.meta.url)));
cpSync(fileURLToPath(new URL('../test/fixtures/site-b/', import.meta.url)), root, { recursive: true });
const dev = await devServer(root);
after(() => {
  dev.stop();
  rmSync(root, { recursive: true, force: true });
});

test(
  'Sources window: the (i) note opens above the window and Esc closes it',
  { timeout: 90000 },
  async () => {
    const browser = await sharedBrowser();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const p = await context.newPage();
      await p.goto(`${dev.url}/?edit`);
      await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
      await p.locator('.list-item-row__main', { hasText: 'Sources' }).first().click();
      const info = p.locator('dialog.sources-dialog [aria-label="About Sources"]');
      await info.waitFor();
      await info.click();
      const pop = p.locator('.popover');
      await pop.waitFor();
      const onTop = await p.evaluate(() => {
        const note = document.querySelector('.popover');
        const r = note.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!hit && note.contains(hit);
      });
      assert.equal(onTop, true, 'the note is covered by the window');
      await p.keyboard.press('Escape');
      await pop.waitFor({ state: 'detached' });
      assert.equal(
        await p.locator('dialog.sources-dialog').isVisible(),
        true,
        'the window stays open',
      );
    } finally {
      await context.close();
    }
  },
);
