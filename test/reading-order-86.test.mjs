// #86: the widget list is the reading order. A widget listed after one it shows above on the
// page says so under its name; a section with two or more widgets has the (i) about it.
/* global document */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { browserFile, devServer, sharedBrowser } from './helpers/browser-server.mjs';
import { readingOrder, phoneStack } from '../src/render/layout/grid.js';

const text = (id, t, base) => ({
  id,
  type: 'text',
  body: [{ style: 'paragraph', text: [{ t }] }],
  ...(base ? { layout: { base } } : {}),
});
const button = (id, label, base) => ({
  id,
  type: 'button',
  label,
  config: { link: { href: 'mailto:hello@example.com' } },
  layout: { base },
});

test('readingOrder: by desktop top (a follower from its leader), then left, then list order; the phone stack follows it', () => {
  const ws = [
    text('wdg-a', 'A', { col: 1, span: 40, row: 1 }),
    text('wdg-b', 'B', { col: 60, span: 40, row: 14 }),
    button('wdg-c', 'C', { col: 60, span: 20, row: 2 }),
    text('wdg-d', 'D', { link: { to: 'wdg-b', gap: 3 } }),
  ];
  assert.deepEqual(
    readingOrder(ws).map((w) => w.id),
    ['wdg-a', 'wdg-c', 'wdg-b', 'wdg-d'],
  );
  // phoneStack stacks in that order: each follows the one before it there
  const stack = phoneStack(ws);
  assert.equal(stack.get('wdg-a').link, null);
  assert.equal(stack.get('wdg-c').link.to, 'wdg-a');
  assert.equal(stack.get('wdg-b').link.to, 'wdg-c');
  assert.equal(stack.get('wdg-d').link.to, 'wdg-b');
});

await browserFile();
const root = mkdtempSync(new URL('../node_modules/.ewcms-86-', import.meta.url).pathname);
cpSync(new URL('./fixtures/site-b/', import.meta.url).pathname, root, { recursive: true });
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
      {
        id: 'sec-ro02',
        widgets: [
          text('wdg-ro05', 'Contact'),
          text('wdg-ro06', 'Write me.', { link: { to: 'wdg-ro05', gap: 2 } }),
          button('wdg-ro07', 'Email me', { link: { to: 'wdg-ro06', gap: 3 } }),
        ],
      },
      { id: 'sec-ro03', widgets: [text('wdg-ro08', 'Alone')] },
    ],
  }),
);
const dev = await devServer(root);
after(() => {
  dev.stop();
  rmSync(root, { recursive: true, force: true });
});

const NOTE = 'Shown above the';

test(
  'section list: marks a widget shown above one listed before it, the (i), the grip title; dragging it up clears the mark',
  { timeout: 120000 },
  async () => {
    const browser = await sharedBrowser();
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const p = await context.newPage();
      await p.goto(`${dev.url}/404/?edit&at=page`);
      await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
      const card = (id) => p.locator(`.card[data-section="${id}"]`);
      const row = (id) => p.locator(`[data-widget-row="${id}"]`);
      await row('wdg-ro03').waitFor();

      // listed after the Text, placed above it: the Button row says so
      assert.equal(
        (await row('wdg-ro03').innerText()).includes('Shown above the Text on the page'),
        true,
      );
      assert.equal((await row('wdg-ro01').innerText()).includes(NOTE), false);
      assert.equal((await row('wdg-ro02').innerText()).includes(NOTE), false);
      // a section whose list order matches the page: no mark
      for (const id of ['wdg-ro05', 'wdg-ro06', 'wdg-ro07'])
        assert.equal((await row(id).innerText()).includes(NOTE), false, id);

      // the (i): none on a section with one widget, one on sections with two or more
      assert.equal(await card('sec-ro03').locator('[aria-label="About this section"]').count(), 0);
      assert.equal(await card('sec-ro02').locator('[aria-label="About this section"]').count(), 1);
      const info = card('sec-ro01').locator('[aria-label="About this section"]');
      assert.equal(await info.count(), 1);
      await info.click();
      const pop = p.locator('.popover');
      await pop.waitFor();
      assert.match(
        await pop.innerText(),
        /Widgets are listed in reading order: the order screen readers and search engines read\. Where\s+they show is set on the page\./,
      );
      await p.keyboard.press('Escape');
      await pop.waitFor({ state: 'detached' });

      // the list is named as the reading order; the grip says what a drag changes
      assert.equal(
        await card('sec-ro01').locator('ul').first().getAttribute('aria-label'),
        'Reading order of widgets of Section 1',
      );
      assert.equal(
        await row('wdg-ro03').locator('[title^="Drag"]').getAttribute('title'),
        'Drag to change reading order',
      );

      // drag the Button above the Text in the list: the mark goes
      const grip = await row('wdg-ro03')
        .locator('[title="Drag to change reading order"]')
        .boundingBox();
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
        () => {
          const list = document.querySelector('.card[data-section="sec-ro01"] ul');
          return (
            [...list.querySelectorAll('[data-widget-row]')].map((e) => e.dataset.widgetRow)[1] ===
            'wdg-ro03'
          );
        },
        null,
        { timeout: 10000 },
      );
      assert.equal((await card('sec-ro01').innerText()).includes(NOTE), false);
    } finally {
      await context.close();
    }
  },
);
