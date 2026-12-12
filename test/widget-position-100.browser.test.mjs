// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, src/render/, src/widgets/, src/client/, test/fixtures/site-b/
// #100: the Layout tab's Position (Column and Row) types a widget's exact place in the preview.
// The rules (unlink on a typed row, followers, Phone view, Undo, the column limit) are in
// test/place-at-100.test.mjs; this one check needs a browser: typing Column and Row shows the
// widget there in the preview.
/* global getComputedStyle */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { browserFile, devServer, sharedBrowser } from './helpers/browser-server.mjs';
import { fileURLToPath } from 'node:url';

await browserFile();
const root = mkdtempSync(fileURLToPath(new URL('../node_modules/.ewcms-100-', import.meta.url)));
cpSync(fileURLToPath(new URL('./fixtures/site-b/', import.meta.url)), root, { recursive: true });
const dev = await devServer(root);
after(() => {
  dev.stop();
  rmSync(root, { recursive: true, force: true });
});

const frameOf = (p) => p.frames().find((f) => f.url().includes('draft='));

// where a widget shows in the preview: its column and its shown row
const place = (p, id) =>
  frameOf(p).$eval('[data-widget="' + id + '"]', (e) => {
    const s = getComputedStyle(e);
    return {
      col: parseInt(s.getPropertyValue('--c'), 10),
      row: parseInt(e.style.getPropertyValue('--fr') || s.getPropertyValue('--r'), 10),
    };
  });

// read the place until it is the one wanted: the preview redraws after an edit, and may swap its
// page while it does (a read in between fails and is read again)
async function showsAt(p, id, want) {
  let last;
  const end = Date.now() + 15000;
  while (Date.now() < end) {
    last = await place(p, id).catch(() => null);
    if (last && last.col === want.col && last.row === want.row) return last;
    await p.waitForTimeout(100); // polling interval, not a wait for a result
  }
  return last;
}

async function type(p, label, value) {
  const field = p.locator('.settings-popup--widget input[aria-label="' + label + '"]');
  await field.fill(String(value));
  await field.press('Enter');
}

test('typing Column and Row in the Layout tab shows the widget there in the preview', { timeout: 60000 }, async () => {
  const browser = await sharedBrowser();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1500 } });
  const p = await context.newPage();
  try {
    await p.goto(dev.url + '/about/?edit&at=page');
    await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
    await frameOf(p).waitForSelector('[data-widget="wdg-ab7l"]');
    await frameOf(p).dblclick('[data-widget="wdg-ab7l"]', { force: true });
    const popup = p.locator('.settings-popup--widget');
    await popup.waitFor();
    const column = popup.locator('input[aria-label="Column"]');
    if (!(await column.isVisible())) await popup.locator('.tabs__btn', { hasText: 'LAYOUT' }).click();
    await column.waitFor();
    await type(p, 'Column', 2);
    await type(p, 'Row', 5);
    assert.deepEqual(await showsAt(p, 'wdg-ab7l', { col: 2, row: 5 }), { col: 2, row: 5 }, 'shows at column 2, row 5');
    assert.equal(await column.inputValue(), '2');
    assert.equal(await popup.locator('input[aria-label="Row"]').inputValue(), '5');
  } finally {
    await context.close();
  }
});
