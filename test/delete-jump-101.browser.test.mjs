// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, src/render/, src/widgets/, src/client/, test/fixtures/site-b/
// #101: deleting a widget never moves any other widget, in either view (desktop and phone),
// whichever view the preview shows. Its followers become free at the row they are shown at.
/* global document, getComputedStyle */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { browserFile, devServer, sharedBrowser } from './helpers/browser-server.mjs';
import { fileURLToPath } from 'node:url';

await browserFile();
const root = mkdtempSync(fileURLToPath(new URL('../node_modules/.ewcms-101-', import.meta.url)));
cpSync(fileURLToPath(new URL('./fixtures/site-b/', import.meta.url)), root, { recursive: true });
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

async function switchView(p, view) {
  await p
    .locator('[aria-label="Preview size"]')
    .locator('button,[role=radio]')
    .nth(view === 'phone' ? 1 : 0)
    .click();
  await p.waitForTimeout(1500);
}

// the section's rows as shown in both views, from the view `start` (and back to it)
async function bothViews(p, start) {
  const other = start === 'phone' ? 'desktop' : 'phone';
  await switchView(p, start);
  const rows = { [start]: await shownRows(p) };
  await switchView(p, other);
  rows[other] = await shownRows(p);
  await switchView(p, start);
  return rows;
}

async function selectRow(p, id, mod = false) {
  if (mod) await p.keyboard.down('Control');
  await p.locator('[data-widget-row="' + id + '"] button').first().click();
  if (mod) await p.keyboard.up('Control');
  await p.waitForTimeout(300);
}

async function selectAll(p, ids) {
  await selectRow(p, ids[0]);
  for (const id of ids.slice(1)) await selectRow(p, id, true);
}

async function deleteSelected(p, keys = false) {
  if (keys) await p.keyboard.press('Delete');
  else await p.locator('button[aria-label^="Delete"]').first().click();
  await p.waitForTimeout(2500);
}

function sameRows(before, afterRows, gone, view) {
  for (const id of SECTION) {
    if (gone.includes(id)) continue;
    assert.equal(afterRows[id], before[id], `${id} stays where it was shown (${view}): ${before[id]} -> ${afterRows[id]}`);
  }
  for (const id of gone) assert.equal(id in afterRows, false, `${id} is deleted`);
}

async function checkBoth(p, start, before, gone) {
  const after = await bothViews(p, start);
  sameRows(before.desktop, after.desktop, gone, 'desktop');
  sameRows(before.phone, after.phone, gone, 'phone');
}

const cases = [
  { name: 'deleting a leader on Desktop', view: 'desktop', del: ['wdg-ab0h'] },
  { name: 'deleting a leader with the preview on Phone', view: 'phone', del: ['wdg-ab0h'] },
  {
    name: 'deleting two selected widgets with the Delete key on Phone, one following the other',
    view: 'phone',
    del: ['wdg-ab0h', 'wdg-ab1t'],
    keys: true,
  },
  { name: 'deleting a widget in the middle of a chain on Desktop', view: 'desktop', del: ['wdg-ab1t'] },
];

for (const c of cases) {
  test(`${c.name}: every remaining widget stays where it was shown, desktop and phone`, { timeout: 120000 }, async () => {
    const browser = await sharedBrowser();
    const { context, p } = await openAbout(browser);
    try {
      const before = await bothViews(p, c.view);
      assert.equal(Object.keys(before.desktop).length, SECTION.length);
      await selectAll(p, c.del);
      await deleteSelected(p, c.keys);
      await checkBoth(p, c.view, before, c.del);
    } finally {
      await context.close();
    }
  });
}

test('undo brings the deleted widget back and its follower is linked to it again', { timeout: 120000 }, async () => {
  const browser = await sharedBrowser();
  const { context, p } = await openAbout(browser);
  try {
    const before = await bothViews(p, 'desktop');
    await selectRow(p, 'wdg-ab0h');
    await deleteSelected(p);
    await p.keyboard.press('Control+z');
    await p.locator('[data-widget-row="wdg-ab0h"]').waitFor();
    await p.waitForTimeout(800);
    await checkBoth(p, 'desktop', before, []);
    await p.keyboard.press('Control+s');
    await p.waitForTimeout(800);
    const widgets = pageFile().sections[0].widgets;
    assert.equal(widgets.find((x) => x.id === 'wdg-ab1t').layout.base.link?.to, 'wdg-ab0h');
  } finally {
    await context.close();
  }
});
