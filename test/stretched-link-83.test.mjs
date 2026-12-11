// #83: a clickable List item is a <div class="li li--link"> with one stretched link (the title's
// <a class="li__link">, whose ::after covers the item). A Button inside keeps its own link and sits
// above the covering link. In Chrome, on a copy of fixture site-b whose people List uses a Card
// template with a Button: clicking the card's empty space opens the item, clicking a Button with
// its own URL goes to that URL, an "Item's link" Button goes to the item, no <a> is nested, and the
// title keeps the item's full width.
/* global document, getComputedStyle */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { loadContent } from '../src/cli/content.mjs';
import { cloneTemplate } from '../src/widgets/list/presets.js';

const PORT = 5483;
const root = mkdtempSync(new URL('../node_modules/.ewcms-83-', import.meta.url).pathname);
cpSync(new URL('../test/fixtures/site-b/', import.meta.url).pathname, root, { recursive: true });
const tpl = cloneTemplate(loadContent(root), 'people', 'preset:card');
tpl.sections[0].widgets.push({
  id: 'wdg-view',
  type: 'button',
  role: 'button',
  label: 'Projects',
  layout: { base: { col: 1, span: 40, link: { to: tpl.sections[0].widgets.at(-1).id, gap: 3 } } },
  config: {},
});
tpl.preview = { from: 'people', columns: 3 };
mkdirSync(join(root, 'content/templates'), { recursive: true });
const pageFile = join(root, 'content/en/pages/pag-yzuw.json');
const page = JSON.parse(readFileSync(pageFile, 'utf8'));
const setList = (o) => {
  if (Array.isArray(o)) return o.forEach(setList);
  if (o && typeof o === 'object') {
    if (o.type === 'list' && o.source?.from === 'people') o.config.template = 'tpl-card';
    Object.values(o).forEach(setList);
  }
};
setList(page);
writeFileSync(pageFile, JSON.stringify(page, null, 2));
const write = (mode) => {
  const t = structuredClone(tpl);
  const b = t.sections[0].widgets.find((w) => w.id === 'wdg-view');
  delete b.itemLink;
  b.config = {};
  if (mode === 'own') b.config.link = { href: '/about/' };
  if (mode === 'item') b.itemLink = true;
  writeFileSync(join(root, 'content/templates/tpl-card.json'), JSON.stringify(t, null, 2));
};
write('own');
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

const LIST = '/photography/people/';
async function open(browser) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.goto(`http://localhost:${PORT}${LIST}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-list-item]');
  return page;
}
const shape = (page) =>
  page.evaluate(() => {
    const li = document.querySelector('[data-list-item]');
    const btn = li.querySelector('[data-tw="wdg-view"] .btn, .li__button .btn');
    const title = li.querySelector('.li__title');
    const inner = li.getBoundingClientRect().width - 2 * parseFloat(getComputedStyle(li).paddingLeft);
    return {
      tag: li.tagName,
      anchors: li.querySelectorAll('a').length,
      nested: [...li.querySelectorAll('a')].some((a) => a.parentElement.closest('a')),
      itemHref: li.querySelector('a.li__link')?.getAttribute('href'),
      btnTag: btn?.tagName,
      btnHref: btn?.getAttribute('href'),
      titleShare: title.getBoundingClientRect().width / inner,
    };
  });

test('#83: a Button with its own URL in a clickable item keeps it; the card opens the item', { timeout: 90000 }, async () => {
  await up();
  write('own');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    const page = await open(browser);
    const s = await shape(page);
    assert.equal(s.tag, 'DIV');
    assert.equal(s.nested, false, 'no nested <a>');
    assert.match(s.itemHref, /^\/photography\/people\/[^/]+\/$/);
    assert.equal(s.btnTag, 'A', 'the Button is a real link');
    assert.equal(s.btnHref, '/about/');
    assert.ok(s.titleShare > 0.8, `title takes ${s.titleShare} of the item`);

    // empty space in the card (its bottom-left corner, away from the Button) opens the item
    // a point in the first card that is not on the Button or another link of its own
    const at = await page.evaluate(() => {
      const li = document.querySelector('[data-list-item]');
      const r = li.getBoundingClientRect();
      for (let y = r.top + 4; y < r.bottom - 4; y += 4)
        for (let x = r.left + 4; x < r.right - 4; x += 4) {
          const e = document.elementFromPoint(x, y);
          if (li.contains(e) && !e.closest('a:not(.li__link), button')) return { x, y };
        }
      return null;
    });
    assert.ok(at, 'the card has empty space');
    await page.mouse.click(at.x, at.y);
    await page.waitForURL((u) => u.pathname === s.itemHref, { timeout: 10000 });

    const again = await open(browser);
    await again.locator('[data-list-item]').first().locator('.btn').click();
    await again.waitForURL((u) => u.pathname === '/about/', { timeout: 10000 });
  } finally {
    await browser.close();
  }
});

test("#83: an \"Item's link\" Button in a clickable item links to the item's page, no nested <a>", { timeout: 90000 }, async () => {
  await up();
  write('item');
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    const page = await open(browser);
    const s = await shape(page);
    assert.equal(s.tag, 'DIV');
    assert.equal(s.nested, false, 'no nested <a>');
    assert.equal(s.btnTag, 'A');
    assert.equal(s.btnHref, s.itemHref);
    assert.ok(s.titleShare > 0.8, `title takes ${s.titleShare} of the item`);
    await page.locator('[data-list-item]').first().locator('.btn').click();
    await page.waitForURL((u) => u.pathname === s.itemHref, { timeout: 10000 });
  } finally {
    await browser.close();
  }
});
