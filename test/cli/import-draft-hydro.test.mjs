import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importSquarespace } from '../../src/cli/import-squarespace.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

const FIX = fileURLToPath(new URL('../fixtures/squarespace', import.meta.url));
const DEFAULT_SITE = fileURLToPath(new URL('../../default-site', import.meta.url));
const readFix = (name) => fs.readFileSync(path.join(FIX, name), 'utf8');

let server;
let base;

function send(res, status, body, headers = {}) {
  res.writeHead(status, headers);
  res.end(body);
}

before(async () => {
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://local');
    const p = url.pathname;
    if (p === '/' && url.searchParams.get('format') === 'json')
      return send(res, 200, readFix('hydro-site.json'), { 'Content-Type': 'application/json' });
    if (p === '/sitemap.xml')
      return send(res, 200, readFix('hydro-sitemap.xml'), { 'Content-Type': 'application/xml' });
    if (p === '/' || p === '/home' || p === '/home/')
      return send(res, 200, readFix('hydro-home.html'), { 'Content-Type': 'text/html' });
    if (p === '/behandelingen/hydropeptide' || p === '/behandelingen/hydropeptide/')
      return send(res, 200, readFix('hydropeptide.html'), { 'Content-Type': 'text/html' });
    return send(res, 404, 'missing');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
});

after(() => {
  server.close();
});

function copySite() {
  const root = tempDir('sqs-hydro-');
  fs.cpSync(DEFAULT_SITE, root, { recursive: true });
  return root;
}

function read(root, rel) {
  return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
}

async function importHydro() {
  const root = copySite();
  const code = await importSquarespace(root, [
    'squarespace',
    base,
    '--no-tokens',
    '--no-media',
    '--lang',
    'nl',
  ]);
  return { code, root, out: path.join(root, 'import', 'squarespace') };
}

test('booking hash on a non-home page stays in inventory and drafted link', async () => {
  const { code, root, out } = await importHydro();
  assert.equal(code, 0);
  const inv = JSON.parse(fs.readFileSync(path.join(out, 'inventory.json'), 'utf8'));
  const hydro = inv.pages.find((p) => p.path === '/behandelingen/hydropeptide/');
  const hrefs = hydro.sections
    .flatMap((s) => s.blocks)
    .filter((b) => b.kind === 'button')
    .flatMap((b) => b.buttons.map((btn) => btn.href));
  assert.deepEqual(hrefs, ['/#sz-booking-toggle', '/#sz-booking-toggle']);
  const routes = read(root, 'content/routes.json');
  const page = read(root, `content/nl/pages/${routes.routes['/behandelingen/hydropeptide/']}.json`);
  const buttons = page.sections.flatMap((s) => s.widgets).filter((w) => w.type === 'button');
  assert.equal(buttons.length, 2);
  for (const button of buttons) assert.deepEqual(button.config.link, { href: '/#sz-booking-toggle' });
});

test('price lists stay where each code block was', async () => {
  const { code, root } = await importHydro();
  assert.equal(code, 0);
  const routes = read(root, 'content/routes.json');
  const page = read(root, `content/nl/pages/${routes.routes['/behandelingen/hydropeptide/']}.json`);
  const widgets = page.sections[0].widgets;
  assert.deepEqual(
    widgets.map((w) => w.type),
    ['text', 'list', 'button', 'divider', 'text', 'list', 'button', 'divider'],
  );
  assert.equal(widgets[1].config.showOnly.value, 'HydroGlow');
  assert.equal(widgets[5].config.showOnly.value, 'HydroPeptide facial');
});

test('footer desktop and mobile button copies draft once each', async () => {
  const { code, root, out } = await importHydro();
  assert.equal(code, 0);
  const inv = JSON.parse(fs.readFileSync(path.join(out, 'inventory.json'), 'utf8'));
  const labels = inv.footer
    .flatMap((s) => s.blocks)
    .filter((b) => b.kind === 'button')
    .flatMap((b) => b.buttons.map((btn) => btn.label));
  assert.deepEqual(labels, ['Afspraak Maken', 'Bel - NL', 'WhatsApp - NL']);
  const footer = read(root, 'content/nl/footer.json');
  const drafted = footer.sections.flatMap((s) => s.widgets).filter((w) => w.type === 'button');
  assert.deepEqual(
    drafted.map((w) => w.label),
    ['Afspraak Maken', 'Bel - NL', 'WhatsApp - NL'],
  );
});
