// #82: in a List template that is "Whole item clickable", a Button set to "Item's link" (itemLink)
// made the item's <a> hold the Button's <a>. The browser splits nested <a>s and moves copies of
// the item's <a> into the item's grid, where they take one column: the title squeezed to one
// letter per line. In a real browser (Chrome), on a copy of fixture site-b with a Card template
// (clickable) holding a title, facts and a View button: with Item's link the item's grid holds the
// same widgets, at the same places, as without it, and the title is as wide as the item.
/* global document, getComputedStyle */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { loadContent } from '../src/cli/content.mjs';
import { cloneTemplate } from '../src/widgets/list/presets.js';

const PORT = 5423;
const root = mkdtempSync(new URL('../node_modules/.ewcms-82-', import.meta.url).pathname);
cpSync(new URL('../test/fixtures/site-b/', import.meta.url).pathname, root, { recursive: true });
const tpl = cloneTemplate(loadContent(root), 'people', 'preset:card');
const ws = tpl.sections[0].widgets;
ws.push({
  id: 'wdg-view',
  type: 'button',
  role: 'button',
  label: 'View',
  layout: { base: { col: 1, span: 40, link: { to: ws.at(-1).id, gap: 3 } } },
  config: {},
});
tpl.preview = { from: 'people', columns: 3 };
mkdirSync(join(root, 'content/templates'), { recursive: true });
const write = (itemLink) => {
  const t = structuredClone(tpl);
  const b = t.sections[0].widgets.find((w) => w.id === 'wdg-view');
  if (itemLink) b.itemLink = true;
  else delete b.itemLink;
  writeFileSync(join(root, 'content/templates/tpl-card.json'), JSON.stringify(t, null, 2));
};
write(false);
const dev = spawn('bun', ['bin/ewcms.mjs', 'dev', '--root', root, '--port', String(PORT)], {
  cwd: new URL('..', import.meta.url).pathname,
  stdio: 'ignore',
  detached: true,
});
after(() => {
  try {
    process.kill(-dev.pid);
  } catch {
    // already gone
  }
  rmSync(root, { recursive: true, force: true });
});

async function up() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`http://localhost:${PORT}/`)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('dev server did not start');
}

test("#82: with Item's link, a clickable template's item grid keeps its widgets and their places", { timeout: 90000 }, async () => {
  await up();
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    const look = async () => {
      await page.goto(`http://localhost:${PORT}/__template/tpl-card/`, { waitUntil: 'networkidle' });
      return page.evaluate(() => {
        const items = document.querySelector('.list__items');
        const li = items.querySelector('[data-list-item]');
        const sec = li.querySelector('.sec--item');
        const box = (el) => {
          const r = el.getBoundingClientRect();
          return [Math.round(r.width), Math.round(r.height)];
        };
        return {
          itemTag: li.tagName,
          itemHref: li.querySelector('.li__link')?.getAttribute('href'),
          nested: [...li.querySelectorAll('a')].some((a) => a.parentElement.closest('a')),
          listKids: items.children.length,
          // what the item's grid lays out: its direct children
          gridKids: [...sec.children].map((k) => k.getAttribute('data-tw')),
          places: [...sec.querySelectorAll(':scope > .wgt')].map((w) => {
            const s = getComputedStyle(w);
            return `${w.getAttribute('data-tw')} ${s.gridColumnStart}/${s.gridColumnEnd} ${s.gridRowStart}/${s.gridRowEnd}`;
          }),
          title: box(sec.querySelector('[data-tw] .li__title')),
          item: box(li),
        };
      });
    };
    const off = await look();
    write(true);
    const on = await look();
    assert.equal(off.itemTag, 'DIV');
    assert.ok(off.itemHref);
    assert.equal(off.gridKids.length, 3);
    assert.ok(off.gridKids.every(Boolean));
    assert.equal(on.itemTag, 'DIV', 'the item stays a div (Whole item clickable: its stretched link)');
    assert.equal(on.nested, false, 'no nested <a>');
    assert.equal(on.itemHref, off.itemHref);
    assert.equal(on.listKids, 1, 'no stray copy of the item in the List');
    assert.deepEqual(on.gridKids, off.gridKids);
    assert.deepEqual(on.places, off.places);
    assert.deepEqual(on.title, off.title);
    assert.ok(on.title[0] > on.item[0] * 0.8, `title ${on.title} in item ${on.item}`);
  } finally {
    await browser.close();
  }
});

test("#82: the template Button has no \"Opens the item's page\" switch; the Link picker offers Item's link and the help follows it", { timeout: 60000 }, async () => {
  await up();
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    await page.goto(`http://localhost:${PORT}/__template/tpl-card/?edit`, { waitUntil: 'networkidle' });
    await page.getByText('Edit', { exact: true }).click();
    const frame = () => page.frames().find((f) => f.url().includes('draft='));
    await frame().waitForSelector('[data-tw="wdg-view"]');
    await frame().click('[data-tw="wdg-view"]');
    await page.locator('button[aria-label="Section settings of Button"]').click();
    const picker = page.locator('[role=combobox][aria-label="Link: its value"]');
    await picker.waitFor();
    const linkField = () =>
      picker.evaluate((c) => {
        const f = c.closest('.field');
        return {
          text: f.innerText.replace(/\s+/g, ' ').trim(),
          disabled: c.disabled || c.getAttribute('aria-disabled') === 'true',
          switches: [...f.parentElement.querySelectorAll('[role=switch], input[type=checkbox]')]
            .length,
        };
      });
    const pick = async (label) => {
      await picker.click();
      await page.locator('[role=option]').filter({ hasText: label }).first().click();
      await page.waitForTimeout(400);
    };
    const shown = async () =>
      frame().evaluate(() => {
        const btn = document.querySelector('[data-tw="wdg-view"] .btn');
        return btn?.tagName;
      });

    const start = await linkField();
    assert.equal(start.switches, 0, 'no switch in the Button settings');
    assert.equal(start.disabled, false, 'the Link picker stays on');
    assert.equal(start.text, 'Link Item’s link It opens the item’s page');

    await pick('None');
    assert.equal((await linkField()).text, 'Link Property A property: {url}');

    await pick('Item’s link');
    assert.equal((await linkField()).text, 'Link Item’s link It opens the item’s page');
    // picked again: the Button is a real link to the item's page, above the item's stretched link
    assert.equal(await shown(), 'A');
  } finally {
    await browser.close();
  }
});
