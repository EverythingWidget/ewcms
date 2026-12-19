// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, src/render/, src/widgets/, src/client/, test/fixtures/site-b/
/* global document, getComputedStyle */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, rmSync } from 'node:fs';
import { chromium } from 'playwright';
import { ensureBrowser } from '../../scripts/browser-path.mjs';
import { fileURLToPath } from 'node:url';
import { devServer } from '../helpers/browser-server.mjs';

const SITE = fileURLToPath(new URL('../../node_modules/.ewcms-96-overlay-site/', import.meta.url));
let dev;
let port;
before(async () => {
  rmSync(SITE, { recursive: true, force: true });
  cpSync(fileURLToPath(new URL('../fixtures/site-b/', import.meta.url)), SITE, { recursive: true });
  dev = await devServer(SITE);
  port = new URL(dev.url).port;
});
after(() => {
  try {
    dev.stop();
  } catch {
    // already gone
  }
  rmSync(SITE, { recursive: true, force: true });
});

test(
  'in the browser: a drag moves the selected widget, its edge resizes it, Esc cancels a drag and keeps the selection',
  { timeout: 90000 },
  async () => {
    const browser = await chromium.launch({
      executablePath: await ensureBrowser(),
    });
    try {
      const p = await browser.newPage({ viewport: { width: 1400, height: 900 } });
      await p.goto(`http://localhost:${port}/about/?edit`, { waitUntil: 'networkidle' });
      await p.getByText('Edit', { exact: true }).click();
      const frame = () => p.frames().find((f) => f.url().includes('draft='));
      await frame().waitForSelector('[data-widget="wdg-ab0h"]');
      const off = await (await frame().frameElement()).boundingBox();
      const rect = () =>
        frame().$eval('[data-widget="wdg-ab0h"]', (w) => {
          const r = w.getBoundingClientRect();
          return { l: r.left, t: r.top, w: r.width, h: r.height };
        });
      const place = async () => {
        const label = await frame().evaluate(() => {
          for (const h of document.querySelectorAll('*'))
            if (h.shadowRoot) {
              const s = h.shadowRoot.querySelector('.box.sel');
              return s && !s.hidden ? s.querySelector('.label')?.textContent : null;
            }
          return null;
        });
        const m = /^(\d+)×\S+ · \d+×(\d+)$/.exec(label ?? '');
        return m ? { span: +m[1], col: +m[2] } : null;
      };
      const until = async (read, ok) => {
        let last;
        for (const end = Date.now() + 10000; Date.now() < end; ) {
          last = await read();
          if (ok(last)) return last;
          await p.waitForTimeout(50); // polling interval, not a wait for a result
        }
        return last;
      };
      const drag = async (x, y, dx, during) => {
        await p.mouse.move(off.x + x, off.y + y);
        await p.mouse.down();
        for (let i = 1; i <= 10; i++) await p.mouse.move(off.x + x + (dx * i) / 10, off.y + y);
        if (during) await during();
        await p.mouse.up();
      };

      let r = await rect();
      await p.mouse.click(off.x + r.l + r.w / 2, off.y + r.t + r.h / 2);
      const start = await until(place, Boolean);
      assert.deepEqual(start, { span: 50, col: 60 }, 'the Text is selected');

      const handlesShown = () =>
        frame().evaluate(() => {
          for (const h of document.querySelectorAll('*'))
            if (h.shadowRoot) {
              const handles = [...h.shadowRoot.querySelectorAll('.box.sel .handle')].filter(
                (x) => getComputedStyle(x).display !== 'none',
              );
              return (
                handles.length > 0 &&
                handles.some((x) => x.checkVisibility({ visibilityProperty: true }))
              );
            }
          return false;
        });
      assert.equal(await handlesShown(), true, 'the selected widget shows its handles');
      r = await rect();
      await drag(r.l + r.w / 2, r.t + r.h / 2, -60, async () => {
        assert.equal(
          await until(handlesShown, (shown) => !shown),
          false,
          'handles hide while the widget moves',
        );
      });
      assert.equal(await until(handlesShown, Boolean), true, 'handles show again after the move');
      const moved = await until(place, (now) => now.col < start.col);
      assert.ok(moved.col < start.col, `dragged left: column ${start.col} → ${moved.col}`);
      assert.equal(moved.span, start.span, 'a move keeps its width');

      r = await rect();
      await drag(r.l + 1, r.t + r.h / 2, -60);
      const resized = await until(place, (now) => now.span > moved.span);
      assert.ok(
        resized.span > moved.span,
        `left edge dragged: span ${moved.span} → ${resized.span}`,
      );
      assert.ok(resized.col < moved.col, 'and its left side moved left');

      r = await rect();
      await drag(r.l + r.w / 2, r.t + r.h / 2, 60, async () => {
        const under = await until(place, (now) => JSON.stringify(now) !== JSON.stringify(resized));
        assert.notDeepEqual(under, resized, 'the drag is under way');
        await p.keyboard.press('Escape');
      });
      assert.deepEqual(
        await until(place, (now) => JSON.stringify(now) === JSON.stringify(resized)),
        resized,
        'Esc cancelled the drag',
      );
    } finally {
      await browser.close();
    }
  },
);
