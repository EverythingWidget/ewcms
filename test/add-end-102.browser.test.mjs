// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, src/render/, src/widgets/, src/client/, test/fixtures/site-b/
// #102: a new widget is added at the end of the reading list, below the lowest widget as shown
// on desktop, measured whichever view the preview is in; on phones, below the lowest phone
// widget when the section has a phone layout of its own. No other widget changes row.
/* global document */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { browserFile, devServer, sharedBrowser } from './helpers/browser-server.mjs';
import { fileURLToPath } from 'node:url';

await browserFile();
const root = mkdtempSync(fileURLToPath(new URL('../node_modules/.ewcms-102-', import.meta.url)));
cpSync(fileURLToPath(new URL('./fixtures/site-b/', import.meta.url)), root, { recursive: true });
mkdirSync(root + '/content/templates', { recursive: true });
writeFileSync(
  root + '/content/templates/tpl-t102.json',
  JSON.stringify({
    version: 1,
    kind: 'template',
    name: 'Card',
    sections: [
      {
        id: 'sec-t102',
        widgets: [
          {
            id: 'wdg-t1a1',
            type: 'text',
            body: [{ style: 'heading', text: [{ t: 'A heading that wraps onto a few lines in the card' }] }],
            layout: { base: { col: 1, span: 120, row: 1 } },
          },
          {
            id: 'wdg-t1a2',
            type: 'text',
            body: [{ style: 'paragraph', text: [{ t: 'Some facts under the heading, long enough to take several rows.' }] }],
            layout: { base: { col: 1, span: 120, link: { to: 'wdg-t1a1', gap: 2 } } },
          },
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

const ABOUT = ['wdg-wrvr', 'wdg-ab7l', 'wdg-ab0h', 'wdg-ab1t', 'wdg-ab2f', 'wdg-ab3f', 'wdg-ab4e', 'wdg-ab5i', 'wdg-ab6y'];

async function open(browser, path) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1500 } });
  const p = await context.newPage();
  await p.goto(dev.url + path);
  await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
  return { context, p };
}

// each widget's shown row and bottom (row + rows) in the preview
async function shown(p) {
  const frame = p.frames().find((f) => f.url().includes('draft='));
  await frame.waitForSelector('[data-widget], [data-tw]');
  await p.waitForTimeout(500);
  return frame.evaluate(() => {
    const out = {};
    for (const el of document.querySelectorAll('[data-widget], [data-tw]')) {
      const row = parseInt(el.style.getPropertyValue('--fr'), 10);
      const rows = parseInt(el.style.getPropertyValue('--frs'), 10);
      out[el.dataset.widget || el.dataset.tw] = { row, bottom: row + rows - 1 };
    }
    return out;
  });
}

async function switchView(p, view) {
  await p
    .locator('[aria-label="Preview size"]')
    .locator('button,[role=radio]')
    .nth(view === 'phone' ? 1 : 0)
    .click();
  await p.waitForTimeout(1500);
}

async function addText(p) {
  await p.locator('[aria-label="Add widget to this section"], [aria-label="Add widget"]').first().click();
  await p.waitForTimeout(500);
  await p.locator('dialog[open] button').filter({ hasText: 'Text' }).first().click();
  await p.waitForTimeout(4000);
}

const listOrder = (p) =>
  p.locator('[data-widget-row]').evaluateAll((es) => es.map((e) => e.dataset.widgetRow));

const lowest = (rows, ids) => Math.max(...ids.filter((id) => rows[id]).map((id) => rows[id].bottom));

function unchanged(before, after, ids, view) {
  for (const id of ids) assert.equal(after[id]?.row, before[id]?.row, `${id} keeps its row (${view})`);
}

test('adding a Text while the preview is on Phone: on Desktop it shows below the lowest widget, last in the list', { timeout: 120000 }, async () => {
  const browser = await sharedBrowser();
  const { context, p } = await open(browser, '/about/?edit&at=page');
  try {
    await p.locator('[data-widget-row="wdg-ab1t"]').waitFor();
    const desktopBefore = await shown(p);
    await switchView(p, 'phone');
    const phoneBefore = await shown(p);
    await p.locator('[data-widget-row="wdg-ab1t"] button').first().click();
    await p.waitForTimeout(300);
    await addText(p);
    const phoneAfter = await shown(p);
    const added = Object.keys(phoneAfter).find((id) => !(id in phoneBefore));
    assert.ok(added, 'a widget was added');
    // own phone layout: below the lowest phone widget
    assert.ok(
      phoneAfter[added].row > lowest(phoneBefore, ABOUT),
      `on Phone the new widget starts at ${phoneAfter[added].row}, below ${lowest(phoneBefore, ABOUT)}`,
    );
    unchanged(phoneBefore, phoneAfter, ABOUT, 'phone');
    const order = await listOrder(p);
    assert.equal(order[order.indexOf('wdg-ab6y') + 1], added, 'last in the section list');
    await switchView(p, 'desktop');
    const desktopAfter = await shown(p);
    assert.ok(
      desktopAfter[added].row > lowest(desktopBefore, ABOUT),
      `on Desktop the new widget starts at ${desktopAfter[added].row}, below ${lowest(desktopBefore, ABOUT)}`,
    );
    assert.equal(desktopAfter[added].row, lowest(desktopBefore, ABOUT) + 1, 'directly below');
    unchanged(desktopBefore, desktopAfter, ABOUT, 'desktop');
  } finally {
    await context.close();
  }
});

test('adding on Desktop in a section without its own phone layout: the new widget is last on Phone too', { timeout: 120000 }, async () => {
  const browser = await sharedBrowser();
  const { context, p } = await open(browser, '/?edit&at=page');
  try {
    await p.locator('[data-widget-row="wdg-9phu"]').waitFor();
    await p.locator('[data-widget-row="wdg-9phu"] button').first().click();
    await p.waitForTimeout(300);
    const desktopBefore = await shown(p);
    await addText(p);
    const desktopAfter = await shown(p);
    const added = Object.keys(desktopAfter).find((id) => !(id in desktopBefore));
    assert.ok(added, 'a widget was added');
    const order = await listOrder(p);
    assert.equal(order[order.indexOf('wdg-9phu') + 1], added, 'last in the section list');
    await switchView(p, 'phone');
    const phoneAfter = await shown(p);
    const section = order.slice(0, order.indexOf('wdg-9phu') + 1);
    for (const id of section)
      if (phoneAfter[id])
        assert.ok(phoneAfter[added].row > phoneAfter[id].row, `${added} is below ${id} on Phone`);
  } finally {
    await context.close();
  }
});

test('adding a widget in a template while the preview is on Phone: it shows below the lowest widget on Desktop', { timeout: 120000 }, async () => {
  const browser = await sharedBrowser();
  const { context, p } = await open(browser, '/__template/tpl-t102/?edit&at=page');
  try {
    const desktopBefore = await shown(p);
    assert.ok(desktopBefore['wdg-t1a2'], 'the template shows its widgets');
    await switchView(p, 'phone');
    await addText(p);
    await switchView(p, 'desktop');
    const desktopAfter = await shown(p);
    const added = Object.keys(desktopAfter).find((id) => !(id in desktopBefore));
    assert.ok(added, 'a widget was added');
    const low = lowest(desktopBefore, ['wdg-t1a1', 'wdg-t1a2']);
    assert.ok(desktopAfter[added].row > low, `starts at ${desktopAfter[added].row}, below ${low}`);
    unchanged(desktopBefore, desktopAfter, ['wdg-t1a1', 'wdg-t1a2'], 'desktop');
  } finally {
    await context.close();
  }
});
