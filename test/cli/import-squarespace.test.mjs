import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { importSquarespace } from '../../src/cli/import-squarespace.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

const FIX = fileURLToPath(new URL('../fixtures/squarespace', import.meta.url));
const MODULE = fileURLToPath(new URL('../../src/cli/import-squarespace.mjs', import.meta.url));

const readFix = (name) => fs.readFileSync(path.join(FIX, name), 'utf8');

let png;
let pngLogo;
let pngBg;
let pngCode;
let pngClash;
let pdf;
let server;
let other;
let base;
let otherBase;

function send(res, status, body, headers = {}) {
  res.writeHead(status, headers);
  res.end(body);
}

function siteHandler(kind) {
  return (req, res) => {
    const url = new URL(req.url, 'http://local');
    const p = url.pathname;
    if (kind === 'redirect-host') {
      return send(res, 301, '', { Location: `${base}` });
    }
    if (kind === 'v70') {
      if (p === '/' || p === '')
        return send(res, 200, readFix('v70.html'), { 'Content-Type': 'text/html' });
      return send(res, 404, 'no');
    }
    if (kind === 'plain') {
      if (p === '/' || p === '')
        return send(res, 200, readFix('plain.html'), { 'Content-Type': 'text/html' });
      return send(res, 404, 'no');
    }
    if (p === '/' && url.searchParams.get('format') === 'json')
      return send(res, 200, readFix('site.json'), { 'Content-Type': 'application/json' });
    if (p === '/sitemap.xml')
      return send(res, 200, readFix('sitemap.xml'), { 'Content-Type': 'application/xml' });
    if (p === '/' || p === '/home' || p === '/home/')
      return send(res, 200, readFix('home.html'), { 'Content-Type': 'text/html' });
    if (p === '/inner' || p === '/inner/')
      return send(res, 200, readFix('inner.html'), { 'Content-Type': 'text/html' });
    if (p === '/menu-only' || p === '/menu-only/')
      return send(res, 200, readFix('menu-only.html'), { 'Content-Type': 'text/html' });
    if (p === '/gallery' || p === '/gallery/')
      return send(res, 200, readFix('gallery.html'), { 'Content-Type': 'text/html' });
    if (p === '/404' || p === '/404/' || p === '/blog/tag/news' || p === '/blog/tag/news/')
      return send(res, 200, readFix('simple.html'), { 'Content-Type': 'text/html' });
    if (p === '/cart' || p === '/cart/' || p === '/search' || p === '/search/')
      return send(res, 200, readFix('simple.html'), { 'Content-Type': 'text/html' });
    if (p === '/old' || p === '/old/') return send(res, 301, '', { Location: '/inner/' });
    if (p === '/gone' || p === '/gone/') return send(res, 404, 'missing');
    if (p === '/probe-old' || p === '/probe-old/')
      return send(res, 302, '', { Location: '/inner/' });
    if (p === '/probe-stay' || p === '/probe-stay/')
      return send(res, 200, readFix('simple.html'), { 'Content-Type': 'text/html' });
    if (p === '/s/brochure.pdf') return send(res, 200, pdf, { 'Content-Type': 'application/pdf' });
    if (p.startsWith('/img/')) {
      const accept = String(req.headers.accept || '');
      const body = p.includes('/other/')
        ? pngClash
        : p.includes('logo')
          ? pngLogo
          : p.includes('bg')
            ? pngBg
            : p.includes('code')
              ? pngCode
              : png;
      if (accept.includes('image/png'))
        return send(res, 200, body, { 'Content-Type': 'image/png' });
      return send(res, 200, Buffer.from('webp-bytes'), { 'Content-Type': 'image/webp' });
    }
    return send(res, 404, 'missing');
  };
}

async function listen(handler) {
  const s = http.createServer(handler);
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  return s;
}

before(async () => {
  const solid = (r, g, b) =>
    sharp({ create: { width: 8, height: 8, channels: 3, background: { r, g, b } } })
      .png()
      .toBuffer();
  png = await solid(20, 40, 60);
  pngLogo = await solid(1, 2, 3);
  pngBg = await solid(4, 5, 6);
  pngCode = await solid(7, 8, 9);
  pngClash = await solid(200, 10, 10);
  pdf = Buffer.from('%PDF-1.1\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
  server = await listen(siteHandler('main'));
  base = `http://127.0.0.1:${server.address().port}/`;
  other = await listen(siteHandler('redirect-host'));
  otherBase = `http://127.0.0.1:${other.address().port}/`;
});

after(() => {
  server.close();
  other.close();
});

async function runImport(args, root = tempDir('sqs-import-')) {
  const code = await importSquarespace(root, args);
  return { code, root, out: path.join(root, 'import', 'squarespace') };
}

function inventory(out) {
  return JSON.parse(fs.readFileSync(path.join(out, 'inventory.json'), 'utf8'));
}

test('sitemap lacks the menu-only page; crawl still finds it with inSitemap false', async () => {
  const { code, out } = await runImport(['squarespace', base]);
  assert.equal(code, 0);
  const inv = inventory(out);
  const page = inv.pages.find((p) => p.path === '/menu-only/');
  assert.ok(page);
  assert.equal(page.inSitemap, false);
  assert.ok(
    inv.header.menu.some(
      (item) => item.folder && item.children.some((c) => c.href === '/menu-only/'),
    ),
  );
});

test('start URL redirect to another host on / uses that host', async () => {
  const { code, out } = await runImport(['squarespace', otherBase]);
  assert.equal(code, 0);
  const inv = inventory(out);
  assert.equal(inv.source, base);
  assert.ok(inv.pages.some((p) => p.path === '/inner/'));
});

test('page redirect is recorded; --probe records probed redirect and non-redirect', async () => {
  const { code, out } = await runImport([
    'squarespace',
    base,
    '--probe',
    '/probe-old/,/probe-stay/',
  ]);
  assert.equal(code, 0);
  const inv = inventory(out);
  const pageRedir = inv.redirects.find((r) => r.from === '/old/' && !r.probed);
  assert.equal(pageRedir.status, 301);
  assert.equal(pageRedir.to, '/inner/');
  const probed = inv.redirects.find((r) => r.from === '/probe-old/');
  assert.equal(probed.probed, true);
  assert.equal(probed.status, 302);
  const stay = inv.skipped.find((s) => s.path === '/probe-stay/');
  assert.equal(stay.note, 'probed, no redirect');
});

test('/home/ aliases /; /cart/ skipped; /404/ and tag page kept with system', async () => {
  const { code, out } = await runImport(['squarespace', base]);
  assert.equal(code, 0);
  const inv = inventory(out);
  assert.deepEqual(inv.aliases, [{ from: '/home/', to: '/' }]);
  assert.equal(
    inv.pages.some((p) => p.path === '/home/'),
    false,
  );
  assert.ok(inv.skipped.some((s) => s.path === '/cart/'));
  assert.equal(inv.pages.find((p) => p.path === '/404/').system, '404');
  assert.equal(inv.pages.find((p) => p.path === '/blog/tag/news/').system, 'tag');
});

test('7.0 fixture exits 2 and writes nothing; non-Squarespace exits 2', async () => {
  const v70 = await listen(siteHandler('v70'));
  const plain = await listen(siteHandler('plain'));
  try {
    const root70 = tempDir('sqs-70-');
    const err70 = [];
    const orig = console.error;
    console.error = (msg) => err70.push(String(msg));
    const code70 = await importSquarespace(root70, [
      'squarespace',
      `http://127.0.0.1:${v70.address().port}/`,
    ]);
    console.error = orig;
    assert.equal(code70, 2);
    assert.equal(
      err70[0],
      `Squarespace 7.0 is not supported: http://127.0.0.1:${v70.address().port}/`,
    );
    assert.equal(fs.existsSync(path.join(root70, 'import', 'squarespace')), false);
    const rootPlain = tempDir('sqs-plain-');
    const errPlain = [];
    console.error = (msg) => errPlain.push(String(msg));
    const codePlain = await importSquarespace(rootPlain, [
      'squarespace',
      `http://127.0.0.1:${plain.address().port}/`,
    ]);
    console.error = orig;
    assert.equal(codePlain, 2);
    assert.equal(errPlain[0], `not a Squarespace site: http://127.0.0.1:${plain.address().port}/`);
  } finally {
    v70.close();
    plain.close();
  }
});

test('text runs keep bold, italic, links, br and list kind; sqsSize and align are read', async () => {
  const { out } = await runImport(['squarespace', base, '--no-media']);
  const inv = inventory(out);
  const text = inv.pages
    .find((p) => p.path === '/')
    .sections[0].blocks.find((b) => b.kind === 'text');
  const line = text.lines.find((l) => l.sqsSize === 'large');
  assert.equal(line.align, 'center');
  assert.ok(line.runs.some((r) => r.bold && r.t.includes('bold')));
  assert.ok(line.runs.some((r) => r.italic && r.t.includes('italic')));
  assert.ok(line.runs.some((r) => r.href === '/inner/' && r.newTab));
  assert.ok(line.runs.some((r) => r.br));
  assert.ok(line.runs.some((r) => r.t?.includes('😀')));
  assert.ok(text.lines.some((l) => l.list === 'ul' && l.text === 'One'));
  assert.ok(text.lines.some((l) => l.runs.some((r) => r.href === '/s/brochure.pdf?download=1')));
});

test('section grid uses the fluid-engine class when it differs from the section id', async () => {
  const { out } = await runImport(['squarespace', base, '--no-media']);
  const inv = inventory(out);
  const grid = inv.pages.find((p) => p.path === '/').sections[0].grid;
  assert.equal(grid.desktop.columns, 24);
  assert.equal(grid.desktop.rows, 14);
  assert.equal(grid.phone.columns, 8);
  assert.equal(grid.phone.rows, 29);
});

test('list titles and descriptions keep each paragraph and its formatting', async () => {
  const { out } = await runImport(['squarespace', base, '--no-media']);
  const inv = inventory(out);
  const list = inv.pages
    .find((p) => p.path === '/')
    .sections.flatMap((s) => s.blocks)
    .find((b) => b.kind === 'list');
  assert.equal(list.title.length, 2);
  assert.equal(list.title[0].text, 'Services');
  assert.ok(list.title[0].runs.some((r) => r.bold && r.t.includes('Services')));
  assert.equal(list.title[1].text, 'Book now');
  assert.deepEqual(
    list.items[0].lines.map((l) => l.text),
    ['HydroPeptide', 'Diepe hydratatie', 'Vanaf € 95'],
  );
  assert.ok(list.items[0].lines[0].runs.some((r) => r.bold && r.t.includes('HydroPeptide')));
});

test('grid areas give 1-based content columns; desktop and phone follow the media query', async () => {
  const { out } = await runImport(['squarespace', base, '--no-media']);
  const inv = inventory(out);
  const img = inv.pages.find((p) => p.path === '/').sections[0].blocks.find((b) => b.id === 'img1');
  assert.equal(img.grid.desktop.col, 14);
  assert.equal(img.grid.desktop.span, 11);
  assert.equal(img.grid.phone.col, 1);
  assert.equal(img.grid.phone.span, 8);
});

test('list, gallery, code with table, map, video and accordion blocks keep their fields', async () => {
  const { out } = await runImport(['squarespace', base, '--no-media']);
  const inv = inventory(out);
  const home = inv.pages.find((p) => p.path === '/');
  const list = home.sections.flatMap((s) => s.blocks).find((b) => b.kind === 'list');
  assert.equal(list.layout, 'grid');
  assert.equal(list.items[0].title, 'Cut');
  const code = home.sections.flatMap((s) => s.blocks).find((b) => b.kind === 'code');
  assert.deepEqual(code.table[0].cells, ['Cut', '€ 95']);
  assert.equal(code.priceTable, true);
  const map = home.sections.flatMap((s) => s.blocks).find((b) => b.kind === 'map');
  assert.equal(map.map.mapLat, 52.3);
  assert.equal(map.map.location, 'Studio');
  const video = home.sections.flatMap((s) => s.blocks).find((b) => b.kind === 'video');
  assert.equal(video.url, 'https://video.example/v');
  const accordion = home.sections.flatMap((s) => s.blocks).find((b) => b.kind === 'accordion');
  assert.equal(accordion.items[0].title, 'Q1');
  const gallery = inv.pages.find((p) => p.path === '/gallery/').sections[0].blocks[0];
  assert.equal(gallery.kind, 'gallery');
  assert.equal(gallery.images.length, 2);
});

test('map data-context on a descendant fills lat, lng, location and address', async () => {
  const { parsePage } = await import('../../src/cli/squarespace/parse.mjs');
  const html = `<!doctype html><html><body><main>
    <section data-section-id="mapsec" data-sqsp-section="fluid-engine">
      <div class="sqs-block map-block" data-sqsp-block="map">
        <div class="sqs-block-map" data-context="{&quot;location&quot;:{&quot;mapLat&quot;:52.3261598,&quot;mapLng&quot;:4.8786187,&quot;addressTitle&quot;:&quot;UNIC Derma&quot;,&quot;addressLine1&quot;:&quot;114 Kastelenstraat&quot;,&quot;addressLine2&quot;:&quot;Amsterdam, NH, 1082 EJ&quot;}}"></div>
      </div>
    </section>
  </main></body></html>`;
  const { page } = parsePage(html, 'https://example.test/', 'https://example.test/');
  const map = page.sections[0].blocks.find((b) => b.kind === 'map');
  assert.equal(map.map.mapLat, 52.3261598);
  assert.equal(map.map.mapLng, 4.8786187);
  assert.equal(map.map.location, 'UNIC Derma');
  assert.equal(map.map.address, '114 Kastelenstraat, Amsterdam, NH, 1082 EJ');
});

test('image Accept header saves content-type extension; identical bytes stored once; clash gets -2', async () => {
  const { out } = await runImport(['squarespace', base]);
  const inv = inventory(out);
  const photo = inv.images.find(
    (img) => img.source.includes('/img/photo.png') && !img.source.includes('/other/'),
  );
  assert.equal(photo.file, 'photo.png');
  assert.ok(fs.existsSync(path.join(out, 'media', photo.file)));
  const copy = inv.images.find((img) => img.source.includes('/img/photo-copy.png'));
  assert.equal(copy.sha1, photo.sha1);
  assert.equal(copy.duplicateOf, photo.file);
  assert.equal(copy.file, photo.file);
  const clash = inv.images.find((img) => img.source.includes('/img/other/photo.png'));
  assert.equal(clash.file, 'photo-2.png');
});

test('inventory.md lists every page, redirect and image in inventory.json', async () => {
  const { out } = await runImport(['squarespace', base]);
  const inv = inventory(out);
  const md = fs.readFileSync(path.join(out, 'inventory.md'), 'utf8');
  for (const page of inv.pages) assert.ok(md.includes(page.path), page.path);
  for (const row of inv.redirects) assert.ok(md.includes(row.from), row.from);
  for (const img of inv.images) assert.ok(md.includes(img.source), img.source);
  assert.ok(md.includes('| /inner/ |'));
  assert.ok(md.includes('Inner \\| page'));
  assert.ok(md.includes('- description: Inner SEO'));
  assert.ok(md.includes('- ogTitle: Inner OG'));
  assert.ok(md.includes('- ogDescription: Inner OG desc'));
  assert.ok(md.includes('- canonical: /inner/'));
  assert.ok(md.includes('- robots: index'));
});

test('refusing --out leaves files untouched; re-import into previous output works', async () => {
  const root = tempDir('sqs-out-');
  const blocked = path.join(root, 'taken');
  fs.mkdirSync(blocked);
  fs.writeFileSync(path.join(blocked, 'keep.txt'), 'keep');
  const err = [];
  const orig = console.error;
  console.error = (msg) => err.push(String(msg));
  const refused = await importSquarespace(root, ['squarespace', base, '--out', blocked]);
  console.error = orig;
  assert.equal(refused, 2);
  assert.equal(fs.readFileSync(path.join(blocked, 'keep.txt'), 'utf8'), 'keep');
  assert.equal(fs.existsSync(path.join(blocked, 'inventory.json')), false);

  fs.mkdirSync(path.join(root, 'media'));
  fs.writeFileSync(path.join(root, 'media', 'keep.txt'), 'site');
  console.error = () => {};
  const rootOut = await importSquarespace(root, ['squarespace', base, '--out', root]);
  const mediaOut = await importSquarespace(root, [
    'squarespace',
    base,
    '--out',
    path.join(root, 'media'),
  ]);
  console.error = orig;
  assert.equal(rootOut, 2);
  assert.equal(mediaOut, 2);
  assert.equal(fs.readFileSync(path.join(root, 'media', 'keep.txt'), 'utf8'), 'site');
  assert.equal(fs.existsSync(path.join(root, 'inventory.json')), false);

  const first = await runImport(['squarespace', base], root);
  assert.equal(first.code, 0);
  const second = await runImport(['squarespace', base], root);
  assert.equal(second.code, 0);
  assert.ok(fs.existsSync(path.join(first.out, 'inventory.json')));
});

test('two media runs give the same inventory except generated', async () => {
  const { out } = await runImport(['squarespace', base]);
  const first = inventory(out);
  const again = await runImport(['squarespace', base], path.dirname(path.dirname(out)));
  assert.equal(again.code, 0);
  const second = inventory(out);
  const strip = (inv) => {
    const copy = { ...inv };
    delete copy.generated;
    return copy;
  };
  assert.deepEqual(strip(second), strip(first));
  assert.equal(
    second.images.some((img) => img.duplicateOf && img.source.includes('/img/photo.png?format=')),
    false,
  );
  const photo = second.images.find(
    (img) => img.source.includes('/img/photo.png') && !img.source.includes('/other/'),
  );
  const copy = second.images.find((img) => img.source.includes('/img/photo-copy.png'));
  assert.equal(copy.duplicateOf, photo.file);
});

test('importing src/cli/import-squarespace.mjs does not load Playwright', () => {
  const r = spawnSync(
    process.execPath,
    [
      '-e',
      `await import(${JSON.stringify(pathToFileURL(MODULE).href)});
       const { createRequire } = await import('node:module');
       const req = createRequire(${JSON.stringify(MODULE)});
       const hit = Object.keys(req.cache).some((k) => k.includes('playwright'));
       if (hit) process.exit(1);`,
    ],
    { encoding: 'utf8' },
  );
  assert.equal(r.status, 0, r.stderr || r.stdout);
});

test('help and a missing source write nothing', async () => {
  const root = tempDir('sqs-help-');
  assert.equal(await importSquarespace(root, ['--help']), 0);
  assert.equal(await importSquarespace(root, ['squarespace']), 2);
  assert.equal(fs.existsSync(path.join(root, 'import')), false);
});
