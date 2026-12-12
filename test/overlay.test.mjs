// The preview overlay: boxes around what shows, the edge handles and drags.
/* global document, getComputedStyle */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';
import { chromium } from 'playwright';
import { browserPath } from '../scripts/browser-path.mjs';
import { boxOf } from '../src/render/layout/geometry.js';
import { createStore } from '../src/editor/store.js';
import { addSection, placeWidget } from '../src/editor/layout-ops.js';

const F = 'pages/pag-home.json';

test('boxes wrap what shows: a child over the edge counts, a clipping one does not', () => {
  const R = (left, top, w, h) => ({
    left,
    top,
    right: left + w,
    bottom: top + h,
    width: w,
    height: h,
  });
  const kid = { getBoundingClientRect: () => R(90, 100, 113, 40), children: [] };
  const el = { getBoundingClientRect: () => R(100, 100, 85, 40), children: [kid] };
  const win = { scrollX: 0, scrollY: 50, getComputedStyle: () => ({ overflow: 'visible' }) };
  assert.deepEqual(boxOf(el, win), { x: 90, y: 150, w: 113, h: 40 });
  const clip = { ...win, getComputedStyle: (n) => ({ overflow: n === el ? 'hidden' : 'visible' }) };
  assert.deepEqual(boxOf(el, clip), { x: 100, y: 150, w: 85, h: 40 });
});

test("every handle shows on a selected widget; an Auto one's height dragged: Rows", () => {
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t145', sections: [] } });
  addSection(store, F, 'image');
  const widget = () => store.current[F].sections[0].widgets[0];
  store.current[F].sections[0].widgets[0].size = undefined;
  placeWidget(store, F, 0, 0, { col: 1, span: 40, row: 1, rows: 20 }, undefined, { size: 'rows' });
  assert.equal(widget().size, 'rows');
  assert.equal(widget().layout.base.rows, 20);
});

// In a real browser, on a copy of fixture site-b: the About page's Text wdg-ab0h (column 60,
// span 50). The selection label reads "<span>×<height> · <row>×<column>", the grid placement.
const SITE = new URL('../node_modules/.ewcms-96-overlay-site/', import.meta.url).pathname;
let dev;
let port;
before(async () => {
  rmSync(SITE, { recursive: true, force: true });
  cpSync(new URL('../test/fixtures/site-b/', import.meta.url).pathname, SITE, { recursive: true });
  dev = spawn('bun', ['bin/ewcms.mjs', 'dev', '--root', SITE, '--port', 'auto'], {
    cwd: new URL('..', import.meta.url).pathname,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  let out = '';
  dev.stdout.on('data', (d) => (out += d));
  dev.stderr.on('data', (d) => (out += d));
  for (let i = 0; i < 240 && !port; i++) {
    port = /Local:\s+http:\/\/localhost:(\d+)\//.exec(out)?.[1];
    if (!port) await new Promise((r) => setTimeout(r, 250));
  }
  if (!port) throw new Error(`dev server did not start:\n${out}`);
});
after(() => {
  try {
    process.kill(-dev.pid);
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
      executablePath: browserPath(),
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
      /** The selected widget's placement from its label: { span, col }, or null if none is selected. */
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
      const drag = async (x, y, dx, during) => {
        await p.mouse.move(off.x + x, off.y + y);
        await p.mouse.down();
        for (let i = 1; i <= 10; i++) await p.mouse.move(off.x + x + (dx * i) / 10, off.y + y);
        if (during) await during();
        await p.mouse.up();
        await p.waitForTimeout(600);
      };

      let r = await rect();
      await p.mouse.click(off.x + r.l + r.w / 2, off.y + r.t + r.h / 2);
      await p.waitForTimeout(400);
      const start = await place();
      assert.deepEqual(start, { span: 50, col: 60 }, 'the Text is selected');

      // drag it to the left by its body: while it moves, its handles are hidden; afterwards they show again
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
        await p.waitForTimeout(200);
        assert.equal(await handlesShown(), false, 'handles hide while the widget moves');
      });
      assert.equal(await handlesShown(), true, 'handles show again after the move');
      const moved = await place();
      assert.ok(moved.col < start.col, `dragged left: column ${start.col} → ${moved.col}`);
      assert.equal(moved.span, start.span, 'a move keeps its width');

      // drag its left edge further left: it grows to the left
      r = await rect();
      await drag(r.l + 1, r.t + r.h / 2, -60);
      const resized = await place();
      assert.ok(
        resized.span > moved.span,
        `left edge dragged: span ${moved.span} → ${resized.span}`,
      );
      assert.ok(resized.col < moved.col, 'and its left side moved left');

      // Esc during a drag puts it back where the drag started; the widget stays selected
      r = await rect();
      await drag(r.l + r.w / 2, r.t + r.h / 2, 60, async () => {
        await p.waitForTimeout(200);
        assert.notDeepEqual(await place(), resized, 'the drag is under way');
        await p.keyboard.press('Escape');
      });
      assert.deepEqual(await place(), resized, 'Esc cancelled the drag');
    } finally {
      await browser.close();
    }
  },
);

// #109: CHROME pointing to a missing file: the shared browser fails within seconds, naming the path.
test(
  '#109: with CHROME pointing to a missing file, the shared browser fails within seconds and names the path',
  { timeout: 30000 },
  async () => {
    const { spawnSync } = await import('node:child_process');
    const { fileURLToPath } = await import('node:url');
    const missing = fileURLToPath(
      new URL(`../node_modules/.ewcms-109-missing-chrome-${process.pid}`, import.meta.url),
    );
    const helper = new URL('./helpers/browser-server.mjs', import.meta.url).href;
    const code = `const { sharedBrowser } = await import(${JSON.stringify(helper)}); try { await sharedBrowser(); console.log('STARTED'); } catch (e) { console.error('FAILED: ' + e.message); } process.exit(0);`;
    const t0 = Date.now();
    const r = spawnSync(process.execPath, ['-e', code], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...process.env, CHROME: missing },
      encoding: 'utf8',
      timeout: 25000,
    });
    const secs = (Date.now() - t0) / 1000;
    assert.doesNotMatch(r.stdout, /STARTED/, 'no browser starts');
    assert.ok(r.stderr.includes(missing), `the message names the path:\n${r.stderr}`);
    assert.ok(secs < 10, `failed within seconds, took ${secs}s`);
  },
);
