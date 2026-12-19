// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, src/render/, src/widgets/, src/client/, test/fixtures/site-b/
/* global innerWidth */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ensureBrowser } from '../../scripts/browser-path.mjs';
import { fileURLToPath } from 'node:url';
import { devServer } from '../helpers/browser-server.mjs';

const SITE = fileURLToPath(new URL('../../node_modules/.ewcms-96-add-site/', import.meta.url));

test('in the browser: a widget added right after an edit goes below the widgets as they show now', { timeout: 90000 }, async () => {
  const { cpSync, rmSync } = await import('node:fs');
  const { chromium } = await import('playwright');
  rmSync(SITE, { recursive: true, force: true });
  cpSync(fileURLToPath(new URL('../fixtures/site-b/', import.meta.url)), SITE, { recursive: true });
  const dev = await devServer(SITE);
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

    const before = await boxes();
    await frame().dblclick('[data-widget="wdg-ab1t"]');
    await p.locator('[aria-label^="Style:"]').waitFor();
    await frame().click('[data-widget="wdg-ab1t"]');
    await p.keyboard.press('Control+End');
    for (let i = 0; i < 6; i++) {
      await p.keyboard.press('Enter');
      await p.keyboard.type(`Extra line ${i + 1} to make this text taller.`);
    }
    await p.keyboard.press('Escape');
    await p.locator('.settings-popup button[aria-label="Close"]').click();
    await p.locator('.settings-popup').waitFor({ state: 'detached' });
    await frame().click('[data-widget="wdg-ab1t"]');
    await p.locator('[title="Add widget to this section"]').click({ timeout: 15000 });
    await p.locator('dialog[open] button').filter({ hasText: 'Button' }).first().click();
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
