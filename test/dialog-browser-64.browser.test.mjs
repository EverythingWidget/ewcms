// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, default-site/
// #64: the Dialog in a real browser, on a copy of the default site (no site name: the first-run
// window opens). Its ×, the focus on open, and Esc / a click outside / the × closing it.
/* global document */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { browserFile, devServer, sharedBrowser } from './helpers/browser-server.mjs';
import { fileURLToPath } from 'node:url';

await browserFile();
const root = mkdtempSync(join(tmpdir(), 'ewcms-64-'));
cpSync(fileURLToPath(new URL('../default-site/', import.meta.url)), root, { recursive: true });
const dev = await devServer(root);
after(() => {
  dev.stop();
  rmSync(root, { recursive: true, force: true });
});

test(
  'first-run window: has a ×, focuses its first field; Esc, a click outside and the × close it',
  { timeout: 90000 },
  async () => {
    const browser = await sharedBrowser();
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    try {
      const p = await context.newPage();
      const open = async () => {
        await p.goto(`${dev.url}/?edit`);
        const dlg = p.locator('dialog.first-run-dialog');
        await dlg.waitFor({ state: 'visible' });
        return dlg;
      };
      const dlg = await open();
      assert.equal(await dlg.getAttribute('aria-label'), 'Your new site');
      assert.ok(await dlg.getByRole('button', { name: 'Close' }).isVisible());
      const focused = await p.evaluate(
        () => document.activeElement?.closest('dialog') && document.activeElement.tagName,
      );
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
      await context.close();
    }
  },
);
