// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, src/render/, src/widgets/, src/client/, test/fixtures/site-b/
// #101, #104: deleting or duplicating a widget never moves any other widget, in either view. The
// rules (which widget is freed at which row, where a copy goes, desktop and phone) are in
// test/follower-rows.test.mjs and test/add-widget.test.mjs; these checks need a browser: with the
// preview on Phone, the Desktop rows are read from the hidden copy of the page, and they come out
// right (nothing jumps after a delete, a duplicate lands beside its original on both views).
/* global document, getComputedStyle, getSelection */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pagesOp } from '../src/editor/server/editor-server.mjs';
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
async function shownRows(p, ids = SECTION) {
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
  }, ids);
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
async function settledRows(p, want, ids) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  let last = await shownRows(p, ids);
  const end = Date.now() + 10000;
  for (;;) {
    if (want ? same(last, want) : false) return last;
    await p.waitForTimeout(100); // polling interval, not a wait for a result
    const next = await shownRows(p, ids);
    if (!want && same(next, last)) return last;
    last = next;
    if (Date.now() > end) return last;
  }
}

// the section's rows as shown in both views, ending on the view `start`; with `want`, each view
// is read until it shows what `want` says (or ten seconds)
async function bothViews(p, start, want, ids) {
  const other = start === 'Phone' ? 'Desktop' : 'Phone';
  await switchView(p, start);
  const rows = { [start]: await settledRows(p, want?.[start], ids) };
  await switchView(p, other);
  rows[other] = await settledRows(p, want?.[other], ids);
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

test('duplicating a widget with the preview on Phone: the copy is 2 rows below its original on Desktop and on Phone, no other widget moves', { timeout: 120000 }, async () => {
  const browser = await sharedBrowser();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1500 } });
  const p = await context.newPage();
  try {
    await p.goto(dev.url + '/about/?edit&at=page');
    await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
    await p.locator('[data-widget-row="wdg-ab0h"]').waitFor();
    const before = await bothViews(p, 'Phone');
    const known = await previewFrame(p).evaluate(() => [...document.querySelectorAll('[data-widget]')].map((el) => el.dataset.widget));
    await p.locator('[data-widget-row="wdg-ab0h"] button').first().click();
    await p.locator('button[aria-label^="Duplicate"]').first().click();
    // the preview draws the copy: a widget it didn't have
    let copy;
    for (const end = Date.now() + 15000; !copy && Date.now() < end; ) {
      const ids = await previewFrame(p)
        .evaluate(() => [...document.querySelectorAll('[data-widget]')].map((el) => el.dataset.widget))
        .catch(() => known);
      copy = ids.find((id) => !known.includes(id));
      if (!copy) await p.waitForTimeout(100); // polling interval, not a wait for a result
    }
    assert.ok(copy, 'the copy is in the preview');
    const after = await bothViews(p, 'Phone', undefined, [...SECTION, copy]);
    for (const view of ['Desktop', 'Phone']) {
      for (const id of SECTION) assert.equal(after[view][id], before[view][id], `${id} stays where it was shown (${view})`);
      assert.equal(after[view][copy], before[view]['wdg-ab0h'] + 2, `the copy is 2 rows below its original (${view})`);
    }
  } finally {
    await context.close();
  }
});

// #123: a widget deleted, then a Text typed in one burst, then Ctrl+Z once: the preview shows the
// Text as it was before typing, and the deleted widget stays deleted (the undo is the typing's).
test('Ctrl+Z once after typing in a Text in one burst puts the old text back on screen; the widget deleted before stays deleted', { timeout: 120000 }, async () => {
  const browser = await sharedBrowser();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1500 } });
  const p = await context.newPage();
  try {
    await p.goto(dev.url + '/about/?edit&at=page');
    await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
    await p.locator('[data-widget-row="wdg-ab0h"]').waitFor();
    await previewFrame(p).waitForSelector('[data-widget="wdg-ab1t"]');
    const textOf = () =>
      previewFrame(p).$eval('[data-widget="wdg-ab1t"]', (el) => el.textContent.replace(/\s+/g, ' ').trim());
    const original = await textOf();

    await p.locator('[data-widget-row="wdg-ab0h"] button').first().click();
    await p.locator('button[aria-label^="Delete"]').first().click();
    await previewFrame(p).waitForSelector('[data-widget="wdg-ab0h"]', { state: 'detached' });

    await previewFrame(p).dblclick('[data-widget="wdg-ab1t"]');
    await previewFrame(p).waitForSelector('[data-widget="wdg-ab1t"] [contenteditable="true"]');
    await p.keyboard.press('Control+End');
    await p.keyboard.type(' Typed in one burst.');
    await previewFrame(p).waitForFunction(() =>
      document.querySelector('[data-widget="wdg-ab1t"]').textContent.includes('Typed in one burst.'),
    );

    await p.keyboard.press('Control+z');
    let shown = '';
    for (const end = Date.now() + 3000; Date.now() < end; ) {
      shown = await textOf().catch(() => '');
      if (shown === original) break;
      await p.waitForTimeout(100); // polling interval, not a wait for a result
    }
    assert.equal(shown, original, 'the preview shows the text as it was before typing');
    assert.equal(
      await previewFrame(p).$('[data-widget="wdg-ab0h"]'),
      null,
      'the widget deleted before the typing stays deleted',
    );
  } finally {
    await context.close();
  }
});

// #125: real keys. On a new page named Contact, whose Title Text has a Label line over its Title
// line, the caret goes on the Title line, Ctrl+A selects the whole Text, and "Hello" is typed.
// One Title line "Hello" is left, and the page keeps its name.
test('#125: Title Text, caret on the Title line, Ctrl+A and typing "Hello" leaves one Title line "Hello"; the page name stays', { timeout: 120000 }, async () => {
  const added = pagesOp(root, { op: 'add', slug: 'contact', title: 'Contact' });
  const file = join(root, 'content/en', added.body.created[0]);
  const page = JSON.parse(readFileSync(file, 'utf8'));
  const widget = page.sections[0].widgets[0];
  widget.body = [{ style: 'label', text: [{ t: 'Contact' }] }, ...widget.body];
  writeFileSync(file, JSON.stringify(page, null, 2));

  const browser = await sharedBrowser();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const p = await context.newPage();
  try {
    await p.goto(dev.url + '/contact/?edit&at=page');
    await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
    const frame = previewFrame(p);
    await frame.waitForSelector(`[data-widget="${widget.id}"] [data-line="title"]`);
    const nameOf = () => p.locator('.page-head h2').first().textContent();
    const nameBefore = (await nameOf()).trim();

    await frame.dblclick(`[data-widget="${widget.id}"]`);
    await frame.waitForSelector(`[data-widget="${widget.id}"] [contenteditable="true"]`);
    await frame.click(`[data-widget="${widget.id}"] [data-line="title"]`);
    await p.keyboard.press('Control+a');
    const selected = await frame.evaluate(() => getSelection().toString().replace(/\s+/g, ' ').trim());
    await p.keyboard.type('Hello');
    await frame.waitForFunction(
      (id) => document.querySelector(`[data-widget="${id}"]`).textContent.includes('Hello'),
      widget.id,
    );
    await p.keyboard.press('Escape');
    await p.waitForTimeout(300);
    const lines = await frame.$$eval(`[data-widget="${widget.id}"] [data-line]`, (ls) =>
      ls.map((l) => [l.dataset.line, l.textContent.trim()]),
    );
    assert.equal(selected.toLowerCase(), 'contact contact', 'Ctrl+A selects the whole Text');
    assert.deepEqual(lines, [['title', 'Hello']]);
    assert.equal(nameBefore, 'Contact');
    assert.equal((await nameOf()).trim(), 'Contact', 'the page name is unchanged');
  } finally {
    await context.close();
  }
});
