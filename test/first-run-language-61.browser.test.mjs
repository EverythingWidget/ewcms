// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, default-site/
// #61 (F1): in the first-run dialog "Your new site", the Language dropdown's last options
// ("Nederlands" and below) were covered by the dialog: the popover was moved to <body>, and a
// dialog <dialog> is in the top layer, above the body. In a real browser, on a copy of the
// default site (no site name: the first-run dialog opens): what a click on each option lands on.
/* global document */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { browserFile, devServer, sharedBrowser } from './helpers/browser-server.mjs';
import { fileURLToPath } from 'node:url';

await browserFile();
const root = mkdtempSync(join(tmpdir(), 'ewcms-61-'));
cpSync(fileURLToPath(new URL('../default-site/', import.meta.url)), root, { recursive: true });
const dev = await devServer(root);
after(() => {
  dev.stop();
  rmSync(root, { recursive: true, force: true });
});

test(
  'first-run dialog: every Language option, "Nederlands" too, takes the click',
  { timeout: 60000 },
  async () => {
    const browser = await sharedBrowser();
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    try {
      const p = await context.newPage();
      await p.goto(`${dev.url}/?edit`);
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
      assert.ok(
        hits.some(([t]) => /Nederlands/.test(t)),
        JSON.stringify(hits),
      );
      assert.deepEqual(
        hits.filter(([, ok]) => !ok),
        [],
        'options covered by the dialog',
      );
    } finally {
      await context.close();
    }
  },
);
