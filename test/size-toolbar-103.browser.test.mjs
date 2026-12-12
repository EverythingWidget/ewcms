// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, src/render/, src/widgets/, src/client/, test/fixtures/site-b/
// #103: a selected text widget's toolbar offers Full-width line and Auto height, and no longer
// Shrink to fit. Full-width line still turns the caret's line into a line that fills the width.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { browserFile, devServer, sharedBrowser } from './helpers/browser-server.mjs';
import { fileURLToPath } from 'node:url';

await browserFile();
const root = mkdtempSync(fileURLToPath(new URL('../node_modules/.ewcms-103-', import.meta.url)));
cpSync(fileURLToPath(new URL('./fixtures/site-b/', import.meta.url)), root, { recursive: true });
const dev = await devServer(root);
after(() => {
  dev.stop();
  rmSync(root, { recursive: true, force: true });
});

test('the text toolbar: Full-width line still toggles, and there is no Shrink to fit', { timeout: 90000 }, async () => {
  const browser = await sharedBrowser();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await context.newPage();
  try {
    await p.goto(dev.url + '/about/?edit&at=page');
    await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
    const frame = p.frames().find((f) => f.url().includes('draft='));
    await frame.waitForSelector('[data-widget="wdg-ab7l"]');
    await frame.dblclick('[data-widget="wdg-ab7l"] [data-line], [data-widget="wdg-ab7l"] .ts', { force: true });
    const fit = p.locator('[aria-label="Full-width line"]');
    await fit.waitFor({ timeout: 15000 });
    assert.equal(await p.locator('[aria-label="Shrink to fit"]').count(), 0);
    assert.equal(await p.locator('[aria-label="Auto height"]').count(), 1);
    const was = await fit.getAttribute('aria-pressed');
    await fit.click();
    await p.waitForTimeout(800);
    assert.notEqual(await fit.getAttribute('aria-pressed'), was, 'Full-width line toggles');
    const on = (await fit.getAttribute('aria-pressed')) === 'true';
    assert.equal(await frame.locator('[data-widget="wdg-ab7l"] [data-fit]').count() > 0, on);
  } finally {
    await context.close();
  }
});
