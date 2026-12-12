// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, src/render/, src/widgets/, src/client/, test/fixtures/site-b/
// #101: deleting a widget never moves any other widget, in either view. The rules (which widget
// is freed at which row, desktop and phone, Delete key, Undo) are in test/follower-rows.test.mjs;
// this one check needs a browser: with the preview on Phone, the Desktop rows are read from the
// hidden copy of the page, and they come out right (nothing jumps after a delete).
/* global document, getComputedStyle */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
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
const previewFrame = (p) => p.frames().find((f) => f.url().includes('draft='));

// where each widget of the section shows in the preview: its grid row
async function shownRows(p) {
  const frame = previewFrame(p);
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

// the preview is on the view once the radio is checked and the page in the frame is that wide
async function switchView(p, view) {
  const radio = p.locator('[aria-label="Preview size"]').getByRole('radio', { name: view });
  await radio.click();
  await p.waitForFunction(
    ([name, phone]) => {
      const on = [...document.querySelectorAll('[aria-label="Preview size"] [role=radio]')].find(
        (r) => r.getAttribute('aria-checked') === 'true',
      );
      const frame = [...document.querySelectorAll('iframe')].find((f) => f.src.includes('draft='));
      const w = frame?.getBoundingClientRect().width ?? 0;
      return on?.getAttribute('aria-label') === name && (phone ? w < 700 : w >= 700);
    },
    [view, view === 'Phone'],
  );
}

// the rows once the preview has measured them: the same twice in a row (or, with `want`, equal to it)
async function settledRows(p, want) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  let last = await shownRows(p);
  const end = Date.now() + 10000;
  for (;;) {
    if (want ? same(last, want) : false) return last;
    await p.waitForTimeout(100); // polling interval, not a wait for a result
    const next = await shownRows(p);
    if (!want && same(next, last)) return last;
    last = next;
    if (Date.now() > end) return last;
  }
}

// the section's rows as shown in both views, ending on the view `start`; with `want`, each view
// is read until it shows what `want` says (or ten seconds)
async function bothViews(p, start, want) {
  const other = start === 'Phone' ? 'Desktop' : 'Phone';
  await switchView(p, start);
  const rows = { [start]: await settledRows(p, want?.[start]) };
  await switchView(p, other);
  rows[other] = await settledRows(p, want?.[other]);
  await switchView(p, start);
  return rows;
}

test('deleting a leader with the preview on Phone: every remaining widget stays where it was shown, desktop and phone', { timeout: 120000 }, async () => {
  const browser = await sharedBrowser();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1500 } });
  const p = await context.newPage();
  try {
    await p.goto(dev.url + '/about/?edit&at=page');
    await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
    await p.locator('[data-widget-row="wdg-ab0h"]').waitFor();
    const before = await bothViews(p, 'Phone');
    assert.equal(Object.keys(before.Desktop).length, SECTION.length);
    const expected = {
      Desktop: { ...before.Desktop },
      Phone: { ...before.Phone },
    };
    delete expected.Desktop['wdg-ab0h'];
    delete expected.Phone['wdg-ab0h'];
    await p.locator('[data-widget-row="wdg-ab0h"] button').first().click();
    await p.locator('button[aria-label^="Delete"]').first().click();
    await p.locator('[data-widget-row="wdg-ab0h"]').waitFor({ state: 'detached' });
    await previewFrame(p).waitForSelector('[data-widget="wdg-ab0h"]', { state: 'detached' });
    const after = await bothViews(p, 'Phone', expected);
    for (const view of ['Desktop', 'Phone']) {
      for (const id of SECTION) {
        if (id === 'wdg-ab0h') assert.equal(id in after[view], false, 'it is deleted');
        else assert.equal(after[view][id], before[view][id], `${id} stays where it was shown (${view})`);
      }
    }
  } finally {
    await context.close();
  }
});
