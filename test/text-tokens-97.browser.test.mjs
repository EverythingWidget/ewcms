// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, src/render/, src/widgets/, src/client/, scripts/shot.mjs, test/fixtures/site-b/
// #97: a Text has no source picker; its Property menu is a tree (the page's item, then data sets,
// each with its count and its items) and inserts tokens that name their own data.
/* global document */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { browserFile, devServer, sharedBrowser } from './helpers/browser-server.mjs';
import { PREVIEW_FRAME } from '../scripts/shot.mjs';
import { fileURLToPath } from 'node:url';

await browserFile();
const root = mkdtempSync(fileURLToPath(new URL('../node_modules/.ewcms-97-', import.meta.url)));
cpSync(fileURLToPath(new URL('./fixtures/site-b/', import.meta.url)), root, { recursive: true });
// the 404 page shows no item: a Text with a word of its own
writeFileSync(
  root + '/content/en/pages/pag-078h.json',
  JSON.stringify({
    version: 1,
    kind: 'page',
    id: 'pag-078h',
    meta: { title: 'Not found', description: 'Page not found.' },
    sections: [
      {
        id: 'sec-tk01',
        widgets: [
          { id: 'wdg-tk01', type: 'text', body: [{ style: 'paragraph', text: [{ t: 'Hello' }] }] },
        ],
      },
    ],
  }),
);
const dev = await devServer(root);
after(() => {
  dev.stop();
  rmSync(root, { recursive: true, force: true });
});

async function openMenu(p, path, id) {
  await p.goto(`${dev.url}${path}?edit&at=page`);
  await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
  await p.frameLocator(PREVIEW_FRAME).locator(`[data-widget="${id}"]`).first().click();
  await p.locator('[title^="Edit its text"]').click();
  await p.locator('.widget-toolbar__property').click();
  // the widget's settings popup can sit over the menu at this window size
  await p.evaluate(() =>
    document.querySelectorAll('.settings-popup').forEach((e) => (e.style.visibility = 'hidden')),
  );
  return p.locator('.widget-toolbar__pop');
}
const row = (pop, text) => pop.getByRole('menuitem').filter({ hasText: text });

test(
  'the Property menu on a page with an item: its fields, then Data sets; a data set opens to its count and items, an item to its fields',
  { timeout: 120000 },
  async () => {
    const browser = await sharedBrowser();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const p = await context.newPage();
      const pop = await openMenu(p, '/photography/people/noor-vermeer/', 'wdg-uzz2');
      await pop.waitFor();
      const top = await pop.innerText();
      assert.match(top, /This page’s item · Noor Vermeer/i);
      assert.equal(await row(pop, '{title}').count(), 1);
      assert.match(top, /Data sets/i);
      assert.equal(await row(pop, 'people').count(), 1);

      await row(pop, 'people').click();
      assert.equal(await row(pop, '{people.@count}').count(), 1);
      assert.equal(await row(pop, 'noor-vermeer').count(), 1);
      assert.match(await pop.innerText(), /Noor Vermeer/);

      await row(pop, 'noor-vermeer').click();
      assert.equal(await row(pop, '{people.noor-vermeer.title}').count(), 1);
      assert.match(await pop.innerText(), /A property of Noor Vermeer/i);

      // the back row goes up one level, twice back to the top
      await pop.getByRole('button', { name: /people › Noor Vermeer/ }).click();
      assert.equal(await row(pop, '{people.@count}').count(), 1);
      await pop.getByRole('button', { name: /^people$/ }).click();
      assert.equal(await row(pop, '{title}').count(), 1);

      // picking a field puts it in the text as one property piece
      await row(pop, '{title}').click();
      const chip = p
        .frameLocator(PREVIEW_FRAME)
        .locator('[data-widget="wdg-uzz2"] [data-property="title"]');
      await chip.first().waitFor();
    } finally {
      await context.close();
    }
  },
);

test(
  'the Property menu on a page without an item: only the data sets; a data set count goes in as one property piece',
  { timeout: 120000 },
  async () => {
    const browser = await sharedBrowser();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const p = await context.newPage();
      const pop = await openMenu(p, '/404/', 'wdg-tk01');
      await pop.waitFor();
      const top = await pop.innerText();
      assert.doesNotMatch(top, /This page’s item/i);
      assert.match(top, /Data sets/i);
      assert.equal(await row(pop, 'people').count(), 1);
      await row(pop, 'people').click();
      await row(pop, '{people.@count}').click();
      await p
        .frameLocator(PREVIEW_FRAME)
        .locator('[data-widget="wdg-tk01"] [data-property="people.@count"]')
        .first()
        .waitFor();
    } finally {
      await context.close();
    }
  },
);

test(
  'the Content tab of a Text has no Source row; a List keeps its own',
  { timeout: 120000 },
  async () => {
    const browser = await sharedBrowser();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const p = await context.newPage();
      await p.goto(`${dev.url}/photography/people/noor-vermeer/?edit&at=page`);
      await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
      const frame = p.frameLocator(PREVIEW_FRAME);
      await frame.locator('[data-widget="wdg-uzz2"]').first().dblclick();
      const popup = p.locator('.settings-popup');
      await popup.waitFor();
      assert.equal(await popup.getByText('Source', { exact: true }).count(), 0);
      await frame.locator('[data-widget="wdg-j8hg"]').first().dblclick();
      await popup.getByText('Source', { exact: true }).first().waitFor();
    } finally {
      await context.close();
    }
  },
);
