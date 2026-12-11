// A List's phone columns (config.phoneColumns: the Columns row per layout, the editor's phone view).
/* global document */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { warnings } from '../scripts/test-layout.mjs';
import { loadContent } from '../src/cli/content.mjs';
import { buildRoutes } from '../src/render/routes.js';
import { newWidget, newSection, renderSections } from '../src/render/layout/index.js';
import { checkContent } from '../src/render/validate.js';
import { WIDGET_TYPES } from '../src/widgets/index.js';
import { SITE_A } from './fixtures/index.mjs';

const base = loadContent(SITE_A);

function list(config) {
  const { routes } = buildRoutes(base);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = newWidget('list', ids);
  const widget = { ...w, id: 'wdg-phc1', source: { mode: 'all', from: 'people' } };
  widget.config = { ...w.config, columns: '3', ...config };
  const ctx = { ...base, route: page, routes, curtains: {} };
  const [html] = warnings(() =>
    renderSections(ctx, page, 'pages/pag-test.json', [newSection(ids, [widget])]),
  );
  return { widget, el: parseHTML(`<!doctype html><html><body>${html}</body></html>`).document };
}
const page = (widget) => ({
  version: 1,
  kind: 'page',
  id: 'pag-phcl',
  sections: [{ id: 'sec-phcl', widgets: [widget] }],
});

test('rendered: --list-mcols only when set; left out, a phone shows one column as before', () => {
  const two = list({ phoneColumns: '2' }).el.querySelector('.list__items');
  assert.match(two.getAttribute('style'), /--list-cols:3;--list-mcols:2/);
  const none = list({}).el.querySelector('.list__items');
  assert.equal(none.getAttribute('style'), '--list-cols:3');
});

test('validated: 1, 2 or 3', () => {
  const ok = list({ phoneColumns: '3' }).widget;
  assert.deepEqual(checkContent('pages/pag-xpage.json', page(ok)), []);
  const bad = list({ phoneColumns: '4' }).widget;
  assert.ok(
    checkContent('pages/pag-xpage.json', page(bad)).some((m) => /config.phoneColumns/.test(m)),
  );
});

test('the editor: the Columns row per layout, in the same place (no shift)', () => {
  const row = WIDGET_TYPES.list.config.find((c) => c.key === 'columns');
  assert.deepEqual(row.phone, {
    key: 'phoneColumns',
    label: 'Phone columns',
    options: [
      ['1', '1'],
      ['2', '2'],
      ['3', '3'],
    ],
    default: '1',
  });
});

// In a real browser, on a copy of fixture site-b: the people List wdg-grz4 (3 columns), whose
// phoneColumns is set per case. The columns are counted by how many different left edges the
// items have.
const SITE = new URL('../node_modules/.ewcms-96-phone-site/', import.meta.url).pathname;
const LIST_PAGE = 'content/en/pages/pag-yzuw.json';

test('at a phone (390): a 3-column List shows 1 column, phoneColumns 2 shows 2, 3 shows 3', { timeout: 90000 }, async () => {
  const { spawn } = await import('node:child_process');
  const { cpSync, rmSync, readFileSync, writeFileSync } = await import('node:fs');
  const { chromium } = await import('playwright-core');
  rmSync(SITE, { recursive: true, force: true });
  cpSync(new URL('../test/fixtures/site-b/', import.meta.url).pathname, SITE, { recursive: true });
  const setPhone = (pc) => {
    const d = JSON.parse(readFileSync(`${SITE}${LIST_PAGE}`, 'utf8'));
    const w = d.sections.flatMap((s) => s.widgets).find((x) => x.id === 'wdg-grz4');
    if (pc) w.config.phoneColumns = pc;
    else delete w.config.phoneColumns;
    writeFileSync(`${SITE}${LIST_PAGE}`, JSON.stringify(d, null, 2));
  };
  setPhone();
  const dev = spawn('bun', ['bin/ewcms.mjs', 'dev', '--root', SITE, '--port', 'auto'], {
    cwd: new URL('..', import.meta.url).pathname,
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
      ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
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
      process.kill(-dev.pid);
    } catch {
      // already gone
    }
    rmSync(SITE, { recursive: true, force: true });
  }
});
