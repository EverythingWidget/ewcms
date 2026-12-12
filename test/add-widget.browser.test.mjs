// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, src/render/, src/widgets/, src/client/, test/fixtures/site-b/
// Add widget, in a real browser (moved out of add-widget.test.mjs, #110).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ensureBrowser } from '../scripts/browser-path.mjs';
import { fileURLToPath } from 'node:url';
import { devServer } from './helpers/browser-server.mjs';

// In a real browser, on a copy of fixture site-b: on the About page, right after a Text is made
// taller (so the preview still has to catch up), a Button is added to its section. It goes below
// the Text as it shows now, not where the Text ended before.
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
    await p.waitForTimeout(500);
    await frame().click('[data-widget="wdg-ab1t"]');
    await p.keyboard.press('Control+End');
    for (let i = 0; i < 6; i++) {
      await p.keyboard.press('Enter');
      await p.keyboard.type(`Extra line ${i + 1} to make this text taller.`);
    }
    await p.keyboard.press('Escape');
    // straight away, while the preview may still be catching up; the section stays picked
    await frame().click('[data-widget="wdg-ab1t"]');
    await p.locator('[title="Add widget to this section"]').click({ timeout: 15000 });
    await p.locator('dialog[open] button').filter({ hasText: 'Button' }).first().click();
    await p.waitForTimeout(2000);
    const after = await boxes();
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
