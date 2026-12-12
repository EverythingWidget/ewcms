// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, src/render/, src/widgets/, src/client/, test/fixtures/site-b/
// #100: the Layout tab's Position (Column and Row) types a widget's exact place in the preview.
// A free widget moves there, one undo step per typed value. A typed row on a widget that follows
// another unlinks it and puts it at that row, and its own followers stay with it. In Phone view
// the fields edit the phone layout only. A column past the grid is limited to it.
/* global document, getComputedStyle */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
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

const pageFile = () => JSON.parse(readFileSync(root + '/content/en/pages/pag-lyos.json', 'utf8'));
const stored = (id) => pageFile().sections.flatMap((s) => s.widgets || []).find((w) => w.id === id)?.layout;

async function openAbout(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1500 } });
  const p = await context.newPage();
  await p.goto(dev.url + '/about/?edit&at=page');
  await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
  const frame = p.frames().find((f) => f.url().includes('draft='));
  await frame.waitForSelector('[data-widget="wdg-ab0h"]');
  return { context, p };
}

const frameOf = (p) => p.frames().find((f) => f.url().includes('draft='));

// where a widget shows in the preview: its column, its shown row, and what it follows
async function place(p, id) {
  return frameOf(p).$eval('[data-widget="' + id + '"]', (e) => {
    const s = getComputedStyle(e);
    const n = (v) => parseInt(v, 10);
    return {
      col: n(s.getPropertyValue('--c')),
      row: n(e.style.getPropertyValue('--fr') || s.getPropertyValue('--r')),
      mcol: n(s.getPropertyValue('--mc')),
      link: (e.dataset.link || '').split(' ')[0],
      mlink: (e.dataset.mlink || '').split(' ')[0],
    };
  });
}

const popup = (p) => p.locator('.settings-popup--widget');

async function openLayout(p, id) {
  if (!(await popup(p).count())) {
    await frameOf(p).dblclick('[data-widget="' + id + '"]', { force: true });
    await popup(p).waitFor();
  }
  if (!(await popup(p).locator('input[aria-label="Column"]').isVisible())) {
    await popup(p).locator('.tabs__btn', { hasText: 'LAYOUT' }).click();
  }
  await popup(p).locator('input[aria-label="Column"]').waitFor();
  await p.waitForTimeout(400);
}

const field = (p, label) => popup(p).locator('input[aria-label="' + label + '"]');
const fieldValue = async (p, label) => Number(await field(p, label).inputValue());

async function type(p, label, value) {
  const i = field(p, label);
  await i.click();
  await i.fill(String(value));
  await i.press('Enter');
  await p.evaluate(() => document.activeElement?.blur());
  await p.waitForTimeout(1500);
}

async function undo(p) {
  await p.evaluate(() => document.activeElement?.blur());
  await p.keyboard.press('Control+z');
  await p.waitForTimeout(1200);
}

async function switchView(p, view) {
  await p.locator('[aria-label="Preview size"]').getByRole('radio', { name: view }).click();
  await p.waitForTimeout(2000);
}

async function save(p) {
  await p.keyboard.press('Control+s');
  await p.waitForTimeout(1000);
}

test('typing Column 2 and Row 5 on a free widget shows it there, and Undo puts each back', { timeout: 60000 }, async () => {
  const browser = await sharedBrowser();
  const { context, p } = await openAbout(browser);
  try {
    const before = await place(p, 'wdg-ab7l');
    await openLayout(p, 'wdg-ab7l');
    assert.equal(await fieldValue(p, 'Column'), before.col);
    assert.equal(await fieldValue(p, 'Row'), before.row);
    await type(p, 'Column', 2);
    await p.waitForTimeout(1200); // past the undo grouping window, so each typed value is its own step
    await type(p, 'Row', 5);
    const moved = await place(p, 'wdg-ab7l');
    assert.equal(moved.col, 2, 'shows at column 2');
    assert.equal(moved.row, 5, 'shows at row 5');
    assert.equal(await fieldValue(p, 'Column'), 2);
    assert.equal(await fieldValue(p, 'Row'), 5);
    await undo(p);
    const one = await place(p, 'wdg-ab7l');
    assert.equal(one.row, before.row, 'one Undo puts the row back');
    assert.equal(one.col, 2);
    await undo(p);
    const two = await place(p, 'wdg-ab7l');
    assert.equal(two.col, before.col, 'the next Undo puts the column back');
    assert.equal(two.row, before.row);
  } finally {
    await context.close();
  }
});

test('typing a row on a linked widget unlinks it, shows it at that row, and its followers stay with it', { timeout: 60000 }, async () => {
  const browser = await sharedBrowser();
  const { context, p } = await openAbout(browser);
  try {
    const before = await place(p, 'wdg-ab0h');
    const followerBefore = await place(p, 'wdg-ab1t');
    assert.equal(before.link, 'wdg-ab7l');
    assert.equal(followerBefore.link, 'wdg-ab0h');
    await openLayout(p, 'wdg-ab0h');
    assert.equal(await fieldValue(p, 'Row'), before.row, 'Row shows the row it is shown at');
    const target = before.row + 14;
    await type(p, 'Row', target);
    const moved = await place(p, 'wdg-ab0h');
    const follower = await place(p, 'wdg-ab1t');
    assert.equal(moved.link, '', 'unlinked');
    assert.equal(moved.row, target, 'shows at the typed row');
    assert.equal(follower.link, 'wdg-ab0h', 'its follower still follows it');
    assert.equal(follower.row - followerBefore.row, target - before.row, 'its follower moved with it');
    await undo(p);
    const back = await place(p, 'wdg-ab0h');
    assert.equal(back.link, 'wdg-ab7l', 'Undo links it again');
    assert.equal(back.row, before.row);
  } finally {
    await context.close();
  }
});

test('in Phone view the fields change only the phone layout', { timeout: 60000 }, async () => {
  const browser = await sharedBrowser();
  const { context, p } = await openAbout(browser);
  try {
    await save(p);
    const deskBefore = await place(p, 'wdg-ab3f');
    await openLayout(p, 'wdg-ab3f');
    await switchView(p, 'Phone');
    await openLayout(p, 'wdg-ab3f');
    const phoneBefore = await place(p, 'wdg-ab3f');
    assert.equal(await fieldValue(p, 'Column'), phoneBefore.mcol, 'Column shows the phone column');
    assert.equal(await fieldValue(p, 'Row'), phoneBefore.row, 'Row shows the phone row');
    await type(p, 'Column', 5);
    const target = phoneBefore.row + 20;
    await type(p, 'Row', target);
    const phoneAfter = await place(p, 'wdg-ab3f');
    assert.equal(phoneAfter.mcol, 5, 'phone column changed');
    assert.equal(phoneAfter.row, target, 'phone row changed');
    await save(p);
    const layout = stored('wdg-ab3f');
    assert.equal(layout.phone.col, 5);
    assert.equal(layout.base.col, 92, 'desktop column unchanged');
    assert.deepEqual(layout.base.link, { to: 'wdg-ab1t', gap: 3 }, 'desktop link unchanged');
    await switchView(p, 'Desktop');
    const deskAfter = await place(p, 'wdg-ab3f');
    assert.equal(deskAfter.col, deskBefore.col, 'desktop shows the same column');
    assert.equal(deskAfter.row, deskBefore.row, 'desktop shows the same row');
  } finally {
    await context.close();
  }
});

test('a column past the grid is limited to the last column that fits the widget', { timeout: 60000 }, async () => {
  const browser = await sharedBrowser();
  const { context, p } = await openAbout(browser);
  try {
    await openLayout(p, 'wdg-ab7l');
    await type(p, 'Column', 2);
    const max = Number(await field(p, 'Column').getAttribute('max'));
    assert.ok(max >= 2 && max < 120, 'the field knows the last column that fits');
    await type(p, 'Column', 200);
    const moved = await place(p, 'wdg-ab7l');
    assert.equal(moved.col, max, 'limited to the last column that fits');
    assert.equal(await fieldValue(p, 'Column'), max, 'the field shows the limited column');
  } finally {
    await context.close();
  }
});
