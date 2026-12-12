// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, src/render/, src/widgets/, src/client/, scripts/shot.mjs, test/fixtures/site-b/
// #99: the Property menu's drill-in rows (a Data sets row, an item row) are ListItemRows with the
// menu look. They still open the next level by click and by Enter, stay menu items, and ↑/↓ move
/* global document */
// between them and the field rows.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { browserFile, devServer, sharedBrowser } from './helpers/browser-server.mjs';
import { PREVIEW_FRAME } from '../scripts/shot.mjs';
import { fileURLToPath } from 'node:url';

await browserFile();
const root = mkdtempSync(fileURLToPath(new URL('../node_modules/.ewcms-99-', import.meta.url)));
cpSync(fileURLToPath(new URL('./fixtures/site-b/', import.meta.url)), root, { recursive: true });
const dev = await devServer(root);
after(() => {
  dev.stop();
  rmSync(root, { recursive: true, force: true });
});

async function openMenu(p) {
  await p.goto(`${dev.url}/photography/people/noor-vermeer/?edit&at=page`);
  await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
  await p.frameLocator(PREVIEW_FRAME).locator('[data-widget="wdg-uzz2"]').first().click();
  await p.locator('[title^="Edit its text"]').click();
  await p.locator('.widget-toolbar__property').click();
  await p.evaluate(() =>
    document.querySelectorAll('.settings-popup').forEach((e) => (e.style.visibility = 'hidden')),
  );
  const pop = p.locator('.widget-toolbar__pop');
  await pop.waitFor();
  return pop;
}
const row = (pop, text) => pop.getByRole('menuitem').filter({ hasText: text });
/** The text of the menu row that has focus (its main control), or ''. */
const focusedText = (p) => p.evaluate(() => document.activeElement?.textContent?.trim() ?? '');

async function withPage(fn) {
  const browser = await sharedBrowser();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await fn(await context.newPage());
  } finally {
    await context.close();
  }
}

test(
  'clicking a Data sets row opens that set; clicking an item row opens its fields; the drill-in rows are menu items',
  { timeout: 120000 },
  () =>
    withPage(async (p) => {
      const pop = await openMenu(p);
      assert.equal(await row(pop, 'people').count(), 1, 'the Data sets row is a menu item');
      await row(pop, 'people').click();
      assert.equal(await row(pop, '{people.@count}').count(), 1);
      assert.equal(await row(pop, 'noor-vermeer').count(), 1, 'the item row is a menu item');
      await row(pop, 'noor-vermeer').click();
      assert.equal(await row(pop, '{people.noor-vermeer.title}').count(), 1);
    }),
);

test(
  'Enter on a focused Data sets row opens that set; Enter on a focused item row opens its fields',
  { timeout: 120000 },
  () =>
    withPage(async (p) => {
      const pop = await openMenu(p);
      await row(pop, 'people').focus();
      await p.keyboard.press('Enter');
      await row(pop, '{people.@count}').waitFor();
      await row(pop, 'noor-vermeer').focus();
      await p.keyboard.press('Enter');
      await row(pop, '{people.noor-vermeer.title}').waitFor();
    }),
);

test(
  'arrow keys move between the field rows and the drill-in rows',
  { timeout: 120000 },
  () =>
    withPage(async (p) => {
      const pop = await openMenu(p);
      const fields = pop.getByRole('menuitem');
      // last field row of the page's item, then the first Data sets row
      const texts = await fields.allInnerTexts();
      const peopleAt = texts.findIndex((t) => t.trim().startsWith('people'));
      assert.ok(peopleAt > 0, 'field rows come before the Data sets rows');
      await fields.nth(peopleAt - 1).focus();
      await p.keyboard.press('ArrowDown');
      assert.match(await focusedText(p), /^people/);
      await p.keyboard.press('ArrowDown');
      assert.match(await focusedText(p), /^places/);
      await p.keyboard.press('ArrowUp');
      assert.match(await focusedText(p), /^people/);
      await p.keyboard.press('ArrowUp');
      assert.equal((await focusedText(p)).replace(/\s+/g, ''), texts[peopleAt - 1].replace(/\s+/g, ''));

      // inside a set: the count row, then the item rows
      await row(pop, 'people').click();
      await row(pop, '{people.@count}').focus();
      await p.keyboard.press('ArrowDown');
      assert.match(await focusedText(p), /^Noor Vermeer/);
      await p.keyboard.press('ArrowUp');
      assert.match(await focusedText(p), /^\{people\.@count\}/);
    }),
);
