import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importSquarespace } from '../../src/cli/import-squarespace.mjs';
import { isId } from '../../src/render/layout/ids.js';
import { isSlug } from '../../src/render/content/files.js';
import { checkContentOf } from '../../src/cli/cli.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

const FIX = fileURLToPath(new URL('../fixtures/squarespace/inventory', import.meta.url));
const DEFAULT_SITE = fileURLToPath(new URL('../../default-site', import.meta.url));

function copySite() {
  const root = tempDir('sqs-draft-');
  fs.cpSync(DEFAULT_SITE, root, { recursive: true });
  return root;
}

function copyInventory() {
  const dir = tempDir('sqs-inv-');
  fs.cpSync(FIX, dir, { recursive: true });
  return dir;
}

function read(root, rel) {
  return JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
}

function walk(dir, rel = '', out = []) {
  for (const name of fs.readdirSync(dir).sort()) {
    const abs = path.join(dir, name);
    const next = rel ? `${rel}/${name}` : name;
    if (fs.statSync(abs).isDirectory()) walk(abs, next, out);
    else out.push(next);
  }
  return out;
}

function snapshot(root) {
  const files = walk(path.join(root, 'content'));
  return Object.fromEntries(
    files.map((rel) => [rel, fs.readFileSync(path.join(root, 'content', rel))]),
  );
}

async function draft(root, extra = []) {
  const inventory = copyInventory();
  const code = await importSquarespace(root, [
    'squarespace',
    '--from',
    inventory,
    '--lang',
    'nl',
    ...extra,
  ]);
  return { code, inventory };
}

function widgetsOf(page) {
  return (page.sections || []).flatMap((s) => s.widgets || []);
}

test('drafting the fixture inventory into default-site gives 0 check problems', async () => {
  const root = copySite();
  const { code } = await draft(root);
  assert.equal(code, 0);
  assert.deepEqual(await checkContentOf(root), []);
  assert.equal(fs.existsSync(path.join(root, 'content', 'nl', 'pages')), true);
  assert.equal(fs.existsSync(path.join(root, 'media', 'hero.png')), true);
  assert.equal(fs.existsSync(path.join(root, 'files', 'brochure.pdf')), true);
  const theme = read(root, 'content/theme.json');
  assert.deepEqual(theme.palette, ['#f2efe9', '#cfc8b8', '#c45c26', '#212121', '#101010']);
  assert.deepEqual(
    theme.typography.families.map((f) => f.family),
    ['Playfair Display', 'Lato'],
  );
  assert.equal(theme.typography.fonts.display, 'Playfair Display');
  assert.equal(theme.typography.fonts.body, 'Lato');
  const header = read(root, 'content/header.json');
  assert.equal(header.logo, 'hero.png');
  assert.equal(header.cta.show, true);
  assert.equal(header.socialIcons, true);
  assert.equal(header.phoneToggle.icon, 'lines');
  assert.equal(read(root, 'content/nl/header.json').cta.label, 'Book');
  assert.equal(read(root, 'content/site.json').url, 'https://studio.example');
  assert.equal(read(root, 'content/nl/site.json').name, 'Studio Site');
});

test('importing twice gives byte-equal content', async () => {
  const root = copySite();
  const first = await draft(root);
  assert.equal(first.code, 0);
  const before = snapshot(root);
  const second = await importSquarespace(root, [
    'squarespace',
    '--from',
    first.inventory,
    '--lang',
    'nl',
    '--force',
  ]);
  assert.equal(second, 0);
  const after = snapshot(root);
  assert.deepEqual(Object.keys(after).sort(), Object.keys(before).sort());
  for (const key of Object.keys(before)) assert.equal(after[key].equals(before[key]), true, key);
});

test('changed content is refused without --force and replaced with it', async () => {
  const root = copySite();
  const page = path.join(root, 'content', 'en', 'pages', 'pag-home.json');
  fs.writeFileSync(page, `${fs.readFileSync(page, 'utf8')}\n`);
  const inventory = copyInventory();
  const refused = [];
  const orig = console.error;
  console.error = (msg) => refused.push(String(msg));
  const code = await importSquarespace(root, ['squarespace', '--from', inventory, '--lang', 'nl']);
  console.error = orig;
  assert.equal(code, 2);
  assert.equal(refused[0], 'content/ is not the default content: pass --force to replace it');
  const replaced = await importSquarespace(root, [
    'squarespace',
    '--from',
    inventory,
    '--lang',
    'nl',
    '--force',
  ]);
  assert.equal(replaced, 0);
  assert.equal(fs.existsSync(path.join(root, 'content', 'nl')), true);
});

test('each mapping row writes the widget, source or note in the table', async () => {
  const root = copySite();
  const { code, inventory } = await draft(root);
  assert.equal(code, 0);
  const routes = read(root, 'content/routes.json');
  const home = read(root, `content/nl/pages/${routes.routes['/']}.json`);
  const widgets = widgetsOf(home);
  const notes = fs.readFileSync(path.join(inventory, 'draft-notes.md'), 'utf8');
  assert.ok(widgets.some((w) => w.type === 'text' && w.body.some((l) => l.style === 'title')));
  assert.ok(widgets.some((w) => w.type === 'image' && w.src === 'hero.png'));
  assert.ok(widgets.some((w) => w.type === 'button' && w.config?.style === 'secondary'));
  assert.ok(widgets.some((w) => w.type === 'list' && w.config?.template === 'preset:row'));
  assert.ok(widgets.some((w) => w.type === 'embed' && /iframe/.test(w.code)));
  assert.match(notes, /widget script on one page/);
  assert.ok(widgets.some((w) => w.type === 'text' && w.body.some((l) => l.text?.[0]?.t === 'Steps')));
  assert.ok(widgets.some((w) => w.type === 'table' && w.rows.length === 2));
  assert.ok(widgets.some((w) => w.type === 'list' && w.config?.arrangement === 'carousel'));
  assert.ok(widgets.some((w) => w.type === 'list' && w.config?.template === 'preset:image'));
  assert.ok(widgets.some((w) => w.type === 'map' && w.address === 'Dam, Amsterdam'));
  assert.ok(widgets.some((w) => w.type === 'social-icons'));
  assert.ok(widgets.some((w) => w.type === 'video' && /youtube/.test(w.url)));
  assert.match(notes, /video URL is not YouTube or Vimeo/);
  assert.ok(widgets.some((w) => w.type === 'text' && w.body.some((l) => l.style === 'subheading' && l.text?.[0]?.t === 'Question')));
  assert.ok(widgets.some((w) => w.type === 'divider'));
  assert.equal(
    widgets.some((w) => w.type === 'text' && w.body.some((l) => l.text?.[0]?.t === '')),
    false,
  );
  assert.match(notes, /form fields: Name, Email/);
  assert.match(notes, /unknown block mystery/);
  assert.match(notes, /linked image/);
  assert.match(notes, /choose List template and columns/);
  assert.match(notes, /accordion drafted as Text/);
  assert.equal(fs.existsSync(path.join(root, 'content', 'nl', 'sources', 'prices.json')), true);
});

test('price tables in one section under different headings get different groups', async () => {
  const root = copySite();
  const { code } = await draft(root);
  assert.equal(code, 0);
  const prices = read(root, 'content/nl/sources/prices.json');
  const groups = [...new Set(prices.items.map((item) => item.group))];
  assert.ok(groups.includes('Welcome'));
  assert.ok(groups.includes('Color'));
  const routes = read(root, 'content/routes.json');
  const home = read(root, `content/nl/pages/${routes.routes['/']}.json`);
  const lists = widgetsOf(home).filter((w) => w.config?.template === 'preset:row');
  const values = lists.map((w) => w.config.showOnly.value).sort();
  assert.deepEqual(values, ['Color', 'Welcome']);
});

test('internal links, redirects and /s/ files become page, page and file links', async () => {
  const root = copySite();
  const { code } = await draft(root);
  assert.equal(code, 0);
  const routes = read(root, 'content/routes.json');
  const home = read(root, `content/nl/pages/${routes.routes['/']}.json`);
  const runs = widgetsOf(home)
    .filter((w) => w.type === 'text')
    .flatMap((w) => w.body.flatMap((l) => l.text));
  const contact = routes.routes['/contact/'];
  assert.ok(runs.some((r) => r.link?.page === contact));
  assert.ok(runs.some((r) => r.link?.href === '/contact/#form'));
  assert.ok(runs.some((r) => r.link?.page === contact && r.t === ' old'));
  assert.ok(runs.some((r) => r.link?.file === 'brochure.pdf'));
  const button = widgetsOf(home).find((w) => w.type === 'button' && w.label === 'Contact');
  assert.equal(button.config.link.page, contact);
});

test('page titles lose the site-title suffix; /home/ is a redirect; 302 is kept', async () => {
  const root = copySite();
  const { code } = await draft(root);
  assert.equal(code, 0);
  const routes = read(root, 'content/routes.json');
  const home = read(root, `content/nl/pages/${routes.routes['/']}.json`);
  const contact = read(root, `content/nl/pages/${routes.routes['/contact/']}.json`);
  assert.equal(home.meta.title, 'Home');
  assert.equal(contact.meta.title, 'Contact');
  assert.ok(routes.redirects.some((r) => r.from === '/home/' && r.to === '/'));
  assert.ok(routes.redirects.some((r) => r.from === '/gone/' && r.status === 302 && r.to === '/contact/'));
  assert.equal(
    routes.redirects.some((r) => r.from === '/old/'),
    false,
  );
});

test('ids pass isId and source item ids pass isSlug', async () => {
  const root = copySite();
  const { code } = await draft(root);
  assert.equal(code, 0);
  const routes = read(root, 'content/routes.json');
  for (const id of Object.values(routes.routes)) assert.equal(isId(id, 'pag'), true, id);
  const header = read(root, 'content/header.json');
  const walkMenu = (items) => {
    for (const item of items) {
      assert.equal(isId(item.id, 'mn'), true, item.id);
      if (item.children) walkMenu(item.children);
    }
  };
  walkMenu(header.menu);
  for (const file of fs.readdirSync(path.join(root, 'content', 'nl', 'pages'))) {
    const page = read(root, `content/nl/pages/${file}`);
    assert.equal(isId(page.id, 'pag'), true);
    for (const section of page.sections) {
      assert.equal(isId(section.id, 'sec'), true, section.id);
      for (const widget of section.widgets) assert.equal(isId(widget.id, 'wdg'), true, widget.id);
    }
  }
  for (const file of fs.readdirSync(path.join(root, 'content', 'nl', 'sources'))) {
    if (!file.endsWith('.json') || file.endsWith('.schema.json')) continue;
    const source = read(root, `content/nl/sources/${file}`);
    for (const item of source.items) assert.equal(isSlug(item.id), true, item.id);
  }
});

test('column hints map content column 14 of 24 to col 66 and phone column 3 of 8 to col 16', async () => {
  const root = copySite();
  const { code } = await draft(root);
  assert.equal(code, 0);
  const routes = read(root, 'content/routes.json');
  const home = read(root, `content/nl/pages/${routes.routes['/']}.json`);
  const text = widgetsOf(home).find((w) => w.type === 'text' && w.layout?.base?.col === 66);
  assert.ok(text);
  assert.equal(text.layout.phone.col, 16);
});

test('no ewcms site exits 2; --no-draft skips the draft', async () => {
  const empty = tempDir('sqs-nosite-');
  const inventory = copyInventory();
  const err = [];
  const orig = console.error;
  console.error = (msg) => err.push(String(msg));
  const code = await importSquarespace(empty, ['squarespace', '--from', inventory]);
  console.error = orig;
  assert.equal(code, 2);
  assert.equal(err[0], `no ewcms site in ${empty}: run ewcms dev --yes first`);
  const root = copySite();
  const skipped = await importSquarespace(root, [
    'squarespace',
    '--from',
    inventory,
    '--no-draft',
  ]);
  assert.equal(skipped, 0);
  assert.equal(fs.existsSync(path.join(root, 'content', 'en', 'pages', 'pag-home.json')), true);
});
