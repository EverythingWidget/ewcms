// #101: deleting a widget never moves any other widget. Its followers become free at the row
// the preview shows them at (not the row settled from stored heights), and their own followers
// stay linked to them.
/* global document, getComputedStyle */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { browserFile, devServer, sharedBrowser } from './helpers/browser-server.mjs';

await browserFile();
const root = mkdtempSync(new URL('../node_modules/.ewcms-101-', import.meta.url).pathname);
cpSync(new URL('./fixtures/site-b/', import.meta.url).pathname, root, { recursive: true });
const dev = await devServer(root);
after(() => {
  dev.stop();
  rmSync(root, { recursive: true, force: true });
});

const SECTION = ['wdg-ab7l', 'wdg-ab0h', 'wdg-ab1t', 'wdg-ab2f', 'wdg-ab3f', 'wdg-ab4e', 'wdg-ab5i', 'wdg-ab6y'];
const pageFile = () => JSON.parse(readFileSync(root + '/content/en/pages/pag-lyos.json', 'utf8'));

async function openAbout(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1500 } });
  const p = await context.newPage();
  await p.goto(dev.url + '/about/?edit&at=page');
  await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
  await p.locator('[data-widget-row="wdg-ab0h"]').waitFor();
  return { context, p };
}

// where each widget of the section shows in the preview: its grid row
async function shownRows(p) {
  const frame = p.frames().find((f) => f.url().includes('draft='));
  await frame.waitForSelector('[data-widget="wdg-ab7l"]');
  return frame.evaluate((ids) => {
    const out = {};
    for (const id of ids) {
      const el = document.querySelector('[data-widget="' + id + '"]');
      if (!el) continue;
      const st = getComputedStyle(el);
      out[id] = parseInt(el.style.getPropertyValue('--fr') || st.getPropertyValue('--r'), 10);
    }
    return out;
  }, SECTION);
}

async function selectRow(p, id, mod = false) {
  if (mod) await p.keyboard.down('Control');
  await p.locator('[data-widget-row="' + id + '"] button').first().click();
  if (mod) await p.keyboard.up('Control');
  await p.waitForTimeout(300);
}

async function deleteSelected(p) {
  await p.locator('button[aria-label^="Delete"]').first().click();
  await p.waitForTimeout(1200);
}

function sameRows(before, afterRows, gone) {
  for (const id of SECTION) {
    if (gone.includes(id)) continue;
    assert.equal(afterRows[id], before[id], id + ' stays where it was shown');
  }
}

test('deleting a leader leaves its followers and their chain where they were shown', { timeout: 120000 }, async () => {
  const browser = await sharedBrowser();
  const { context, p } = await openAbout(browser);
  try {
    const before = await shownRows(p);
    assert.equal(Object.keys(before).length, SECTION.length);
    await selectRow(p, 'wdg-ab0h');
    await deleteSelected(p);
    sameRows(before, await shownRows(p), ['wdg-ab0h']);

    // undo: the deleted widget is back and its follower follows it again
    await p.keyboard.press('Control+z');
    await p.locator('[data-widget-row="wdg-ab0h"]').waitFor();
    await p.waitForTimeout(800);
    sameRows(before, await shownRows(p), []);
    await p.keyboard.press('Control+s');
    await p.waitForTimeout(800);
    const w = pageFile().sections[0].widgets.find((x) => x.id === 'wdg-ab1t');
    assert.equal(w.layout.base.link?.to, 'wdg-ab0h');
  } finally {
    await context.close();
  }
});

test('deleting two selected widgets, one following the other, leaves the rest where they were shown', { timeout: 120000 }, async () => {
  const browser = await sharedBrowser();
  const { context, p } = await openAbout(browser);
  try {
    const before = await shownRows(p);
    await selectRow(p, 'wdg-ab0h');
    await selectRow(p, 'wdg-ab1t', true);
    await deleteSelected(p);
    sameRows(before, await shownRows(p), ['wdg-ab0h', 'wdg-ab1t']);
  } finally {
    await context.close();
  }
});
