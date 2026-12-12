// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, src/render/, src/widgets/, src/client/, test/fixtures/site-b/
// #86: the widget list is the reading order. The marks, the (i) and the labels are in
// test/reading-order-86.test.mjs; this one check needs a browser: dragging a widget by its grip
// to another place in the list reorders it.
/* global document */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { browserFile, devServer, sharedBrowser } from './helpers/browser-server.mjs';
import { fileURLToPath } from 'node:url';

const text = (id, t, base) => ({
  id,
  type: 'text',
  body: [{ style: 'paragraph', text: [{ t }] }],
  layout: { base },
});
const button = (id, label, base) => ({
  id,
  type: 'button',
  label,
  config: { link: { href: 'mailto:hello@example.com' } },
  layout: { base },
});

await browserFile();
const root = mkdtempSync(fileURLToPath(new URL('../node_modules/.ewcms-86-', import.meta.url)));
cpSync(fileURLToPath(new URL('./fixtures/site-b/', import.meta.url)), root, { recursive: true });
writeFileSync(
  root + '/content/en/pages/pag-078h.json',
  JSON.stringify({
    version: 1,
    kind: 'page',
    id: 'pag-078h',
    meta: { title: 'Not found', description: 'Page not found.' },
    sections: [
      {
        id: 'sec-ro01',
        widgets: [
          text('wdg-ro01', 'Portfolio', { col: 1, span: 50, row: 1 }),
          text('wdg-ro02', 'Recent work', { col: 60, span: 55, row: 14 }),
          button('wdg-ro03', 'See all work', { col: 60, span: 20, row: 2 }),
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

test('dragging a widget by its grip above another in the section list changes the reading order', { timeout: 120000 }, async () => {
  const browser = await sharedBrowser();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const p = await context.newPage();
    await p.goto(`${dev.url}/404/?edit&at=page`);
    await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
    const row = (id) => p.locator(`[data-widget-row="${id}"]`);
    await row('wdg-ro03').waitFor();
    const order = () =>
      p.evaluate(() =>
        [...document.querySelectorAll('.card[data-section="sec-ro01"] ul [data-widget-row]')].map(
          (e) => e.dataset.widgetRow,
        ),
      );
    assert.deepEqual(await order(), ['wdg-ro01', 'wdg-ro02', 'wdg-ro03']);

    // drag the Button above the Text in the list
    const grip = await row('wdg-ro03').locator('[title="Drag to change reading order"]').boundingBox();
    const target = await row('wdg-ro02').boundingBox();
    await p.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await p.mouse.down();
    for (let i = 1; i <= 12; i++)
      await p.mouse.move(
        grip.x + grip.width / 2,
        grip.y + grip.height / 2 + ((target.y + 3 - grip.y - grip.height / 2) * i) / 12,
      );
    await p.mouse.up();
    await p.waitForFunction(
      () =>
        [...document.querySelectorAll('.card[data-section="sec-ro01"] ul [data-widget-row]')].map(
          (e) => e.dataset.widgetRow,
        )[1] === 'wdg-ro03',
      null,
      { timeout: 10000 },
    );
    assert.deepEqual(await order(), ['wdg-ro01', 'wdg-ro03', 'wdg-ro02']);
  } finally {
    await context.close();
  }
});
