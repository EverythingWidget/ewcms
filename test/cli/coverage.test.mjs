import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { coverage } from '../../src/cli/coverage.mjs';
import { importSquarespace } from '../../src/cli/import-squarespace.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

const FIX = fileURLToPath(new URL('../fixtures/squarespace', import.meta.url));
const INV = path.join(FIX, 'inventory');
const DEFAULT_SITE = fileURLToPath(new URL('../../default-site', import.meta.url));

function copySite() {
  const root = tempDir('sqs-cov-');
  fs.cpSync(DEFAULT_SITE, root, { recursive: true });
  return root;
}

function read(root, rel) {
  return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
}

function write(root, rel, data) {
  fs.writeFileSync(path.join(root, rel), `${JSON.stringify(data, null, 2)}\n`);
}

async function pattern(file, a, b, stripe = false) {
  const w = 32;
  const h = 32;
  const buf = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const on = stripe ? x < 16 : x < 16 === y < 16;
      const c = on ? a : b;
      const i = (y * w + x) * 3;
      buf[i] = c[0];
      buf[i + 1] = c[1];
      buf[i + 2] = c[2];
    }
  }
  await sharp(buf, { raw: { width: w, height: h, channels: 3 } })
    .png()
    .toFile(file);
}

async function copyInventory() {
  const dir = tempDir('sqs-cov-inv-');
  fs.cpSync(INV, dir, { recursive: true });
  await pattern(path.join(dir, 'media', 'hero.png'), [220, 30, 30], [250, 250, 250]);
  await pattern(path.join(dir, 'media', 'photo.png'), [20, 40, 200], [10, 10, 10], true);
  return dir;
}

function pageFile(root, route) {
  const routes = read(root, 'content/routes.json');
  const lang = read(root, 'content/site.json').lang || 'en';
  return `content/${lang}/pages/${routes.routes[route]}.json`;
}

function completeSite(root) {
  const homeRel = pageFile(root, '/');
  const home = read(root, homeRel);
  home.sections[0].widgets.push({
    id: 'wdg-covr',
    type: 'text',
    body: [
      { style: 'paragraph', text: [{ t: 'Cut 20' }] },
      { style: 'paragraph', text: [{ t: 'Tint 30' }] },
      { style: 'paragraph', text: [{ t: 'Name' }] },
      { style: 'paragraph', text: [{ t: 'Price' }] },
    ],
  });
  write(root, homeRel, home);
  const routes = read(root, 'content/routes.json');
  routes.redirects.push({ from: '/old/', to: '/contact/' });
  routes.redirects.push({ from: '/missing/', to: '/nowhere/' });
  write(root, 'content/routes.json', routes);
}

async function drafted({ complete = true } = {}) {
  const root = copySite();
  const inventory = await copyInventory();
  const code = await importSquarespace(root, ['squarespace', '--from', inventory, '--lang', 'nl']);
  assert.equal(code, 0);
  if (complete) completeSite(root);
  return { root, inventory };
}

async function run(root, inventory, extra = []) {
  const lines = [];
  const orig = console.log;
  console.log = (msg) => lines.push(String(msg));
  const code = await coverage(root, ['--inventory', inventory, ...extra]);
  console.log = orig;
  return { code, out: lines.join('\n') };
}

function walkTexts(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) walkTexts(item, out);
    return out;
  }
  if (typeof node.t === 'string') out.push(node);
  for (const value of Object.values(node)) walkTexts(value, out);
  return out;
}

test('complete drafted site exits 0; removals exit 1 and name the page', async () => {
  const { root, inventory } = await drafted();
  const ok = await run(root, inventory);
  assert.equal(ok.code, 0, ok.out);
  assert.match(ok.out, /^pages 2\/2$/m);
  assert.match(ok.out, /^images 2\/2$/m);
  assert.match(ok.out, /skipped \/404\/ \(404\)/);

  const homeRel = pageFile(root, '/');
  const home = read(root, homeRel);
  const runText = walkTexts(home).find((row) => row.t === 'Quoted');
  runText.t = '';
  write(root, homeRel, home);
  const missingText = await run(root, inventory);
  assert.equal(missingText.code, 1);
  assert.match(missingText.out, /\n\/\n {2}missing text: Quoted/);

  const restored = await drafted();
  fs.rmSync(path.join(restored.root, 'media', 'hero.png'));
  const missingImage = await run(restored.root, restored.inventory);
  assert.equal(missingImage.code, 1);
  assert.match(missingImage.out, /missing image: hero\.png/);

  const links = await drafted();
  const home2 = read(links.root, pageFile(links.root, '/'));
  const pdf = walkTexts(home2).find((row) => row.link?.file === 'brochure.pdf');
  delete pdf.link;
  write(links.root, pageFile(links.root, '/'), home2);
  const missingLink = await run(links.root, links.inventory);
  assert.equal(missingLink.code, 1);
  assert.match(missingLink.out, /\n\/\n(?:.*\n)* {2}missing link: \/s\/brochure\.pdf/);

  const redirects = await drafted();
  const routes = read(redirects.root, 'content/routes.json');
  routes.redirects = routes.redirects.filter((row) => row.from !== '/gone/');
  write(redirects.root, 'content/routes.json', routes);
  const missingRedirect = await run(redirects.root, redirects.inventory);
  assert.equal(missingRedirect.code, 1);
  assert.match(missingRedirect.out, /missing redirect: \/gone\/ → \/contact\//);

  const menu = await drafted();
  const header = read(menu.root, 'content/nl/header.json');
  header.labels['mn-contact'] = 'Write';
  write(menu.root, 'content/nl/header.json', header);
  const missingMenu = await run(menu.root, menu.inventory);
  assert.equal(missingMenu.code, 1);
  assert.match(missingMenu.out, /missing menu: Contact/);
});

test('text moved to another page is found on that page and counted as found', async () => {
  const { root, inventory } = await drafted();
  const homeRel = pageFile(root, '/');
  const contactRel = pageFile(root, '/contact/');
  const home = read(root, homeRel);
  const contact = read(root, contactRel);
  const quoted = walkTexts(home).find((row) => row.t === 'Quoted');
  quoted.t = '';
  contact.sections[0].widgets[0].body.push({ style: 'paragraph', text: [{ t: 'Quoted' }] });
  write(root, homeRel, home);
  write(root, contactRel, contact);
  const result = await run(root, inventory);
  assert.equal(result.code, 0, result.out);
  assert.match(result.out, /found on \/contact\/: Quoted/);
  assert.match(result.out, /^text \d+\/\d+$/m);
});

test('renamed recompressed image matches; a different image does not; unused is reported', async () => {
  const match = await drafted();
  const renamed = path.join(match.root, 'media', 'hero-copy.jpg');
  await sharp(path.join(match.root, 'media', 'hero.png'))
    .jpeg({ quality: 40 })
    .toFile(renamed);
  const rewrite = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) rewrite(item);
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      if (value === 'hero.png') node[key] = 'hero-copy.jpg';
      else rewrite(value);
    }
  };
  for (const rel of [
    'content/header.json',
    'content/images.json',
    pageFile(match.root, '/'),
    'content/nl/footer.json',
  ]) {
    const doc = read(match.root, rel);
    rewrite(doc);
    write(match.root, rel, doc);
  }
  fs.rmSync(path.join(match.root, 'media', 'hero.png'));
  const matched = await run(match.root, match.inventory);
  assert.equal(matched.code, 0, matched.out);
  assert.match(matched.out, /^images 2\/2$/m);

  const different = await drafted();
  await pattern(path.join(different.root, 'media', 'hero.png'), [0, 255, 0], [255, 0, 255], true);
  const missed = await run(different.root, different.inventory);
  assert.equal(missed.code, 1);
  assert.match(missed.out, /missing image: hero\.png/);

  const unused = await drafted();
  const header = read(unused.root, 'content/header.json');
  delete header.logo;
  write(unused.root, 'content/header.json', header);
  const home = read(unused.root, pageFile(unused.root, '/'));
  home.sections[0].widgets = home.sections[0].widgets.filter((w) => w.src !== 'hero.png');
  delete home.sections[0].background;
  write(unused.root, pageFile(unused.root, '/'), home);
  const unusedRun = await run(unused.root, unused.inventory);
  assert.equal(unusedRun.code, 0, unusedRun.out);
  assert.match(unusedRun.out, /unused: hero\.png → hero\.png/);
});

test('page, file and trailing-slash differences count as the same target', async () => {
  const { root, inventory } = await drafted();
  const homeRel = pageFile(root, '/');
  const home = read(root, homeRel);
  const button = home.sections[0].widgets.find((w) => w.type === 'button' && w.label === 'Contact');
  button.config.link = { href: '/contact' };
  const pdf = walkTexts(home).find((row) => row.link?.file === 'brochure.pdf');
  pdf.link = { href: '/files/brochure.pdf/' };
  write(root, homeRel, home);
  const result = await run(root, inventory);
  assert.equal(result.code, 0, result.out);
  assert.match(result.out, /^links 12\/12$/m);
});

test('a title with | does not break the table; the site-title suffix is ignored', async () => {
  const { root, inventory } = await drafted();
  const inv = read(inventory, 'inventory.json');
  inv.pages.find((page) => page.path === '/contact/').seo.title = 'A | B | Studio Site';
  write(inventory, 'inventory.json', inv);
  const contactRel = pageFile(root, '/contact/');
  const contact = read(root, contactRel);
  contact.meta.title = 'A | B';
  write(root, contactRel, contact);
  const ok = await run(root, inventory);
  assert.equal(ok.code, 0, ok.out);

  contact.meta.title = 'Other';
  write(root, contactRel, contact);
  const missing = await run(root, inventory);
  assert.equal(missing.code, 1);
  assert.match(missing.out, /missing seo title: A \\\| B/);
  assert.doesNotMatch(missing.out, /Studio Site/);
});

test('missing inventory exits 2; --help prints usage; --json writes the report', async () => {
  const root = copySite();
  const err = [];
  const orig = console.error;
  console.error = (msg) => err.push(String(msg));
  const missing = await coverage(root, []);
  console.error = orig;
  assert.equal(missing, 2);
  assert.equal(
    err[0],
    `no inventory in ${path.join(root, 'import', 'squarespace')}: run ewcms import squarespace <url> first`,
  );

  const help = [];
  const log = console.log;
  console.log = (msg) => help.push(String(msg));
  assert.equal(await coverage(root, ['--help']), 0);
  console.log = log;
  assert.equal(help[0], 'usage: ewcms coverage [--inventory <dir>] [--json <file>] [--root <dir>]');

  const draftedSite = await drafted();
  const jsonFile = path.join(draftedSite.root, 'coverage.json');
  const result = await run(draftedSite.root, draftedSite.inventory, ['--json', jsonFile]);
  assert.equal(result.code, 0, result.out);
  const report = read(draftedSite.root, 'coverage.json');
  assert.deepEqual(Object.keys(report).sort(), [
    'images',
    'links',
    'menu',
    'missingPages',
    'redirects',
    'seo',
    'skipped',
    'summary',
    'text',
  ]);
});

const hydroFix = (name) => fs.readFileSync(path.join(FIX, name), 'utf8');
let server;
let base;

before(async () => {
  server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://local');
    const p = url.pathname;
    const send = (status, body, headers = {}) => {
      res.writeHead(status, headers);
      res.end(body);
    };
    if (p === '/' && url.searchParams.get('format') === 'json')
      return send(200, hydroFix('hydro-site.json'), { 'Content-Type': 'application/json' });
    if (p === '/sitemap.xml')
      return send(200, hydroFix('hydro-sitemap.xml'), { 'Content-Type': 'application/xml' });
    if (p === '/' || p === '/home' || p === '/home/')
      return send(200, hydroFix('hydro-home.html'), { 'Content-Type': 'text/html' });
    if (p === '/behandelingen/hydropeptide' || p === '/behandelingen/hydropeptide/')
      return send(200, hydroFix('hydropeptide.html'), { 'Content-Type': 'text/html' });
    return send(404, 'missing');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}/`;
});

after(() => {
  server.close();
});

test('parsed hydro fixture inventory drafts and coverage reads the written pages', async () => {
  const root = copySite();
  const code = await importSquarespace(root, [
    'squarespace',
    base,
    '--no-tokens',
    '--no-media',
    '--lang',
    'nl',
  ]);
  assert.equal(code, 0);
  const inventory = path.join(root, 'import', 'squarespace');
  const inv = read(inventory, 'inventory.json');
  assert.ok(inv.pages.some((page) => page.path === '/behandelingen/hydropeptide/'));
  const result = await run(root, inventory);
  assert.match(result.out, /^pages 2\/2$/m);
  const hydro = read(root, pageFile(root, '/behandelingen/hydropeptide/'));
  const texts = walkTexts(hydro).map((row) => row.t);
  assert.ok(texts.includes('HydroPeptide facial') || texts.some((t) => /HydroPeptide/.test(t)));
  const jsonFile = path.join(root, 'hydro-coverage.json');
  await run(root, inventory, ['--json', jsonFile]);
  const report = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  assert.equal(report.summary.pages.found, 2);
  assert.ok(Array.isArray(report.skipped));
});
