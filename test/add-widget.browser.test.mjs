// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, src/render/, src/widgets/, src/client/, test/fixtures/site-b/
// Add widget, in a real browser (moved out of add-widget.test.mjs, #110). The rules for where a
// new widget goes (Desktop, Phone, templates) are in test/add-widget.test.mjs (#102); this is the
// one check that needs a browser.
/* global innerWidth */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ensureBrowser } from '../scripts/browser-path.mjs';
import { fileURLToPath } from 'node:url';
import { devServer } from './helpers/browser-server.mjs';

// In a real browser, on a copy of fixture site-b: on the About page, right after a Text is made
// taller (so the preview still has to catch up), a Button is added to its section. It goes below
// the Text as it shows now, not where the Text ended before, on Desktop and on Phone.
const SITE = fileURLToPath(new URL('../node_modules/.ewcms-96-add-site/', import.meta.url));

test('in the browser: a widget added right after an edit goes below the widgets as they show now', { timeout: 90000 }, async () => {
  const { cpSync, rmSync } = await import('node:fs');
  const { chromium } = await import('playwright');
  rmSync(SITE, { recursive: true, force: true });
  cpSync(fileURLToPath(new URL('../test/fixtures/site-b/', import.meta.url)), SITE, { recursive: true });
  const dev = await devServer(SITE); // #115: colours off, colour codes stripped before the port is read
  let browser;
  try {
    const port = new URL(dev.url).port;
    browser = await chromium.launch({
      executablePath: await ensureBrowser(),
    });
    const p = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await p.goto(`http://localhost:${port}/about/?edit`, { waitUntil: 'networkidle' });
    await p.getByText('Edit', { exact: true }).click();
    const frame = () => p.frames().find((f) => f.url().includes('draft='));
    await frame().waitForSelector('[data-widget="wdg-ab1t"]');
    const boxes = () =>
      frame().$$eval('[data-widget]', (ws) =>
        Object.fromEntries(
          ws.map((w) => {
            const r = w.getBoundingClientRect();
            return [w.dataset.widget, { top: r.top, bottom: r.bottom }];
          }),
        ),
      );

    // make the tall Text wdg-ab1t taller still, by adding lines at its end in the preview
    const before = await boxes();
    await frame().dblclick('[data-widget="wdg-ab1t"]');
    await p.locator('[aria-label^="Style:"]').waitFor(); // the text is open for typing
    await frame().click('[data-widget="wdg-ab1t"]');
    await p.keyboard.press('Control+End');
    for (let i = 0; i < 6; i++) {
      await p.keyboard.press('Enter');
      await p.keyboard.type(`Extra line ${i + 1} to make this text taller.`);
    }
    await p.keyboard.press('Escape');
    // the Text settings popup stays open after the edit and, since the Width row (#134), covers
    // the Text: close it as a person would, with its close button
    await p.locator('.settings-popup button[aria-label="Close"]').click();
    await p.locator('.settings-popup').waitFor({ state: 'detached' });
    // straight away, while the preview may still be catching up; the section stays picked
    await frame().click('[data-widget="wdg-ab1t"]');
    await p.locator('[title="Add widget to this section"]').click({ timeout: 15000 });
    await p.locator('dialog[open] button').filter({ hasText: 'Button' }).first().click();
    // the preview draws the new widget (it may swap its page while it does: a read in between fails)
    const drawn = async () => {
      for (const end = Date.now() + 15000; Date.now() < end; ) {
        const now = await boxes().catch(() => null);
        if (now && Object.keys(now).some((id) => !(id in before))) return now;
        await p.waitForTimeout(100); // polling interval, not a wait for a result
      }
      return boxes();
    };
    const after = await drawn();
    const added = Object.keys(after).find((id) => !(id in before));
    assert.ok(added, 'a widget was added');
    assert.ok(
      after['wdg-ab1t'].bottom > before['wdg-ab1t'].bottom,
      'the edited Text is taller than before',
    );
    const lowest = Math.max(
      ...Object.entries(after)
        .filter(([id]) => id !== added && (id.startsWith('wdg-ab') || id === 'wdg-wrvr'))
        .map(([, b]) => b.bottom),
    );
    assert.ok(
      after[added].top >= lowest - 1,
      `the added widget starts at ${after[added].top}, below the lowest widget ending at ${lowest}`,
    );

    // the same on Phone: the new widget is below the others there too
    await p.locator('[aria-label="Preview size"]').getByRole('radio', { name: 'Phone' }).click();
    const phone = async () => {
      for (const end = Date.now() + 15000; Date.now() < end; ) {
        const now = await boxes().catch(() => null);
        const narrow = await frame().evaluate(() => innerWidth).catch(() => 9999);
        if (now && added in now && narrow < 700) return now;
        await p.waitForTimeout(100); // polling interval, not a wait for a result
      }
      return boxes();
    };
    const onPhone = await phone();
    const lowestOnPhone = Math.max(
      ...Object.entries(onPhone)
        .filter(([id]) => id !== added && (id.startsWith('wdg-ab') || id === 'wdg-wrvr'))
        .map(([, box]) => box.bottom),
    );
    assert.ok(
      onPhone[added].top >= lowestOnPhone - 1,
      `on Phone the added widget starts at ${onPhone[added].top}, below the lowest widget ending at ${lowestOnPhone}`,
    );
  } finally {
    await browser?.close();
    try {
      dev.stop();
    } catch {
      // already gone
    }
    rmSync(SITE, { recursive: true, force: true });
  }
});
