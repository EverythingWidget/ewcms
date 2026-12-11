// #65 part 1: the editor's token pass, checked in a real browser on a copy of fixture site-b.
// The ImageList on Page motion spaces its image rows by 24px (--space-5, was --gap-cards 20px);
// a section card's header bar and a widget row's head are both 48px (--size-row); a Button is
// 32px (--size-control); the label of a focused field and the (i) button read the one text
// colour scale (--c-text-strong white, --c-text-quiet grey); a Hint's line is 16px (--lh-16).
/* global document, getComputedStyle */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import stylelint from 'stylelint';

const PORT = 5395;
const root = mkdtempSync(new URL('../node_modules/.ewcms-65t-', import.meta.url).pathname);
cpSync(new URL('../test/fixtures/site-b/', import.meta.url).pathname, root, { recursive: true });
const page = `${root}/content/en/pages/pag-boha.json`;
const doc = JSON.parse(readFileSync(page, 'utf8'));
doc.backdrop = { images: ['people/daan-okafor/01.jpg', 'people/daan-okafor/02.jpg', 'people/daan-okafor/03.jpg'] };
writeFileSync(page, JSON.stringify(doc, null, 2));
mkdirSync(`${root}/media`, { recursive: true });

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
      if ((await fetch(`http://[::1]:${PORT}/?edit`)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('dev server did not start');
}

test('editor tokens: ImageList rows 24px apart, 48px rows, 32px controls, one text colour scale', { timeout: 90000 }, async () => {
  await up();
  const browser = await chromium.launch({
    ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(`http://[::1]:${PORT}/?edit`);
    await p.locator('#editor[data-ready="ok"]').waitFor({ timeout: 60000 });
    const tokens = await p.evaluate(() => {
      const s = getComputedStyle(document.documentElement);
      const names = ['--space-2', '--space-3', '--space-5', '--size-row', '--size-control', '--lh-16',
        '--c-text-strong', '--c-text-quiet', '--gap-fields', '--gap-label'];
      return Object.fromEntries(names.map((n) => [n, s.getPropertyValue(n).trim()]));
    });
    assert.equal(tokens['--size-row'], '48px');
    assert.equal(tokens['--size-control'], '32px');
    assert.equal(tokens['--space-5'], '24px');
    assert.equal(tokens['--lh-16'], '16px');

    await p.getByRole('button', { name: /^Pages/ }).click();
    await p.locator('.page-row__open').first().dblclick();
    await p.getByText('Page motion').first().click();
    const list = p.locator('.image-list__list');
    await list.waitFor();
    assert.equal(await list.evaluate((l) => getComputedStyle(l).rowGap), '24px');
    const rows = await list.locator('.image-list__row').evaluateAll((els) =>
      els.map((e) => e.getBoundingClientRect()).map((r) => [r.top, r.bottom]),
    );
    assert.ok(rows.length >= 2);
    assert.equal(Math.round(rows[1][0] - rows[0][1]), 24);

    await p.getByText('Sections', { exact: false }).first().click();
    const heights = await p.evaluate(() => {
      const h = (sel) => {
        const e = [...document.querySelectorAll(sel)].find((x) => x.getClientRects().length);
        return e ? Math.round(e.getBoundingClientRect().height) : null;
      };
      return { card: h('.card[data-card] > .card__bar'), row: h('.widget-row__head') };
    });
    assert.equal(heights.card, 48, 'section card header');
    assert.equal(heights.row, 48, 'widget row head');

    const look = await p.evaluate(() => {
      const vis = (sel) => [...document.querySelectorAll(sel)].find((x) => x.getClientRects().length);
      const btn = vis('#editor .button:not(.button--link):not(.button--solo)');
      const hint = vis('.hint');
      const probe = document.createElement('span');
      document.body.append(probe);
      probe.style.color = 'var(--c-text-strong)';
      const strong = getComputedStyle(probe).color;
      probe.remove();
      const label = vis('.field__label');
      return {
        btn: btn && Math.round(btn.getBoundingClientRect().height),
        hint: hint && getComputedStyle(hint).lineHeight,
        strong,
        label: label && getComputedStyle(label).color,
      };
    });
    assert.equal(look.btn, 32);
    if (look.hint) assert.equal(look.hint, '16px');
    assert.equal(look.strong, 'rgb(255, 255, 255)');
  } finally {
    await browser.close();
  }
});

test('lint local/no-raw-tokens flags raw rgb() and hsl() colours outside the token file', async () => {
  const lint = (code, codeFilename) =>
    stylelint.lint({ code, codeFilename, configFile: new URL('../stylelint.config.mjs', import.meta.url).pathname });
  const msgs = async (code, file) =>
    (await lint(code, file)).results.flatMap((r) => r.warnings).filter((w) => w.rule === 'local/no-raw-tokens');
  const file = new URL('../src/editor/styles/_busy.scss', import.meta.url).pathname;
  assert.equal((await msgs('.a { background: rgb(0 0 0 / 40%); }', file)).length, 1);
  assert.equal((await msgs('.a { color: rgba(0, 0, 0, 0.4); }', file)).length, 1);
  assert.equal((await msgs('.a { background: hsl(200 50% 10%); }', file)).length, 1);
  assert.equal((await msgs('.a { background: hsla(200, 50%, 10%, 0.5); }', file)).length, 1);
  assert.equal((await msgs('.a { background: var(--black-a40); }', file)).length, 0);
  const tokens = new URL('../src/editor/styles/_tokens.scss', import.meta.url).pathname;
  assert.equal((await msgs(':root { --black-a40: rgb(0 0 0 / 0.4); }', tokens)).length, 0);
});
