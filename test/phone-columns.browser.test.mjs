// covers: bin/, vite.js, src/cli/, scripts/browser-path.mjs, test/helpers/browser-server.mjs, src/editor/, src/render/, src/widgets/, src/client/, test/fixtures/site-b/
// A List's phone columns, in a real browser (moved out of phone-columns.test.mjs, #110).
/* global document */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browserPath } from '../scripts/browser-path.mjs';
import { fileURLToPath } from 'node:url';
import { stopTree } from './helpers/browser-server.mjs';

// In a real browser, on a copy of fixture site-b: the people List wdg-grz4 (3 columns), whose
// phoneColumns is set per case. The columns are counted by how many different left edges the
// items have.
const SITE = fileURLToPath(new URL('../node_modules/.ewcms-96-phone-site/', import.meta.url));
const LIST_PAGE = 'content/en/pages/pag-yzuw.json';

test('at a phone (390): a 3-column List shows 1 column, phoneColumns 2 shows 2, 3 shows 3', { timeout: 90000 }, async () => {
  const { spawn } = await import('node:child_process');
  const { cpSync, rmSync, readFileSync, writeFileSync } = await import('node:fs');
  const { chromium } = await import('playwright');
  rmSync(SITE, { recursive: true, force: true });
  cpSync(fileURLToPath(new URL('../test/fixtures/site-b/', import.meta.url)), SITE, { recursive: true });
  const setPhone = (pc) => {
    const d = JSON.parse(readFileSync(`${SITE}${LIST_PAGE}`, 'utf8'));
    const w = d.sections.flatMap((s) => s.widgets).find((x) => x.id === 'wdg-grz4');
    if (pc) w.config.phoneColumns = pc;
    else delete w.config.phoneColumns;
    writeFileSync(`${SITE}${LIST_PAGE}`, JSON.stringify(d, null, 2));
  };
  setPhone();
  const dev = spawn('bun', ['bin/ewcms.mjs', 'dev', '--root', SITE, '--port', 'auto'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  let out = '';
  dev.stdout.on('data', (d) => (out += d));
  dev.stderr.on('data', (d) => (out += d));
  let browser;
  try {
    let port;
    for (let i = 0; i < 240 && !port; i++) {
      port = /Local:\s+http:\/\/localhost:(\d+)\//.exec(out)?.[1];
      if (!port) await new Promise((r) => setTimeout(r, 250));
    }
    if (!port) throw new Error(`dev server did not start:\n${out}`);
    browser = await chromium.launch({
      executablePath: browserPath(),
    });
    const columns = async (pc, width) => {
      setPhone(pc);
      const p = await browser.newPage({ viewport: { width, height: 900 } });
      try {
        await p.goto(`http://localhost:${port}/photography/people/`, { waitUntil: 'networkidle' });
        return await p.evaluate(() => {
          const lefts = [...document.querySelectorAll('[data-widget="wdg-grz4"] .list__items > .li')]
            .map((i) => Math.round(i.getBoundingClientRect().left));
          return new Set(lefts).size;
        });
      } finally {
        await p.close();
      }
    };
    assert.equal(await columns(undefined, 1400), 3, 'desktop: 3 columns');
    assert.equal(await columns(undefined, 390), 1, 'phone, phoneColumns not set: 1 column');
    assert.equal(await columns('2', 390), 2, 'phone, phoneColumns 2: 2 columns');
    assert.equal(await columns('3', 390), 3, 'phone, phoneColumns 3: 3 columns');
  } finally {
    await browser?.close();
    try {
      stopTree(dev.pid);
    } catch {
      // already gone
    }
    rmSync(SITE, { recursive: true, force: true });
  }
});
