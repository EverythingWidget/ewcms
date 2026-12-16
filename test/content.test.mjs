import { isRootFile, langFileName } from '../src/render/files.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadContent, writeFileAtomic } from '../src/cli/content.mjs';
import { readContentFiles, save } from '../src/editor/server/local-data-layer.mjs';
import { checkContent, parseContent } from '../src/render/validate.js';
import { SITE_A } from './fixtures/index.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

const site = { version: 1, url: 'https://example.com' };
const texts = { version: 1, name: 'Site' };
const animations = { version: 1, animations: {}, targets: {}, transitions: {} };

/** content/ in a temp dir; files as { "site.json": data or raw text }. */
function tree(files = {}) {
  const root = tempDir('content-');
  const all = {
    'site.json': site,
    'lang/site.json': texts,
    'animations.json': animations,
    'pages/pag-t041.json': { version: 1, kind: 'page', id: 'pag-t041' },
    'routes.json': { version: 1, routes: { '/': 'pag-t041' } },
    'sources/people.json': { version: 1, items: [{ name: 'Noor' }] },
    ...files,
  };
  for (const [f, data] of Object.entries(all)) {
    const file = path.join(root, isRootFile(f) ? 'content' : 'content/en', langFileName(f));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data, null, 2));
  }
  return root;
}
const read = (root, f) =>
  fs.readFileSync(path.join(root, isRootFile(f) ? 'content' : 'content/en', f), 'utf8');

test('broken JSON: the error names the file, line and column', () => {
  assert.throws(
    () => parseContent('{\n  "a": 1\n  "b": 2\n}', 'pages/pag-lyos.json'),
    /^Error: content\/en\/pages\/pag-lyos\.json: invalid JSON, .* \(line 3, column 3\)$/,
  );
  const root = tree({ 'sources/places.json': '{ "version": 1, "items": [{ "name": "A" },\n] }' });
  assert.throws(() => loadContent(root), /content\/en\/sources\/places\.json: invalid JSON/);
  // the editor's GET /content too
  assert.throws(() => readContentFiles(root), /content\/en\/sources\/places\.json: invalid JSON/);
});

test('shapes: the build stops on a wrong shape and names the file', () => {
  assert.throws(
    () => loadContent(tree({ 'animations.json': [] })),
    /content\/animations\.json: must be an object, not an array/,
  );
  assert.throws(
    () => loadContent(tree({ 'strings.json': { version: 1, header: 'x' } })),
    /content\/en\/strings\.json: "header" must be an object, not a string/,
  );
  // optional keys may be missing
  assert.equal(loadContent(tree()).site.name, 'Site');
});

test('root files: the shared files load from the content root, the texts and footer from the language folder; a leftover en/settings/ is refused', () => {
  const root = tree({
    'header.json': { version: 1, header: [{ id: 'mn-meme', href: 'https://example.com' }] },
    'lang/header.json': { version: 1, labels: { 'mn-meme': 'Me' } },
    'footer.json': { version: 1, sections: [] },
  });
  assert.ok(fs.existsSync(path.join(root, 'content/site.json')));
  assert.ok(fs.existsSync(path.join(root, 'content/en/site.json')));
  assert.ok(fs.existsSync(path.join(root, 'content/en/footer.json')));
  assert.ok(!fs.existsSync(path.join(root, 'content/footer.json')));
  const content = loadContent(root);
  assert.equal(content.site.name, 'Site');
  assert.equal(content.header.header[0].label, 'Me');
  assert.deepEqual(content.footer.sections, []);
  assert.equal('kind' in content.footer, false);
  assert.ok(readContentFiles(root)['header.json'], 'the editor reads it under its name');
  // the old place: a clear error, not a silently empty site
  fs.mkdirSync(path.join(root, 'content/en/settings'));
  fs.writeFileSync(path.join(root, 'content/en/settings/nav.json'), '{ "version": 1 }');
  const old =
    /content\/en\/settings\/ is no longer read: its files go to content\/ \(site\.json, theme\.json, header\.json/;
  assert.throws(() => loadContent(root), old);
  assert.throws(() => readContentFiles(root), old);
});

test('save: a shared file is written at the content root, never under en/', () => {
  const routes = { '/': 'pag-t041' };
  const root = tree({ 'routes.json': { version: 1, routes, redirects: [] } });
  const r = save(root, {
    'site.json': { ...site, robots: 'noindex' },
    'routes.json': { version: 1, routes, redirects: [{ from: '/old/', to: '/' }] },
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(root, 'content/site.json'), 'utf8')).robots,
    'noindex',
  );
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(root, 'content/routes.json'), 'utf8')).redirects[0]
      .from,
    '/old/',
  );
  assert.ok(!fs.existsSync(path.join(root, 'content/en/settings')));
  // the old names are no content files
  assert.equal(save(root, { 'settings/site.json': site }).status, 400);
});

test('checkContent per kind', () => {
  assert.deepEqual(checkContent('site.json', site), []);
  // the name is the language's (content/en/site.json), not the shared file's
  assert.deepEqual(checkContent('site.json', { version: 1, url: 'https://example.com' }), []);
  assert.deepEqual(checkContent('lang/site.json', { version: 1, name: 5 }), [
    '"name" must be a string, not a number',
  ]);
  assert.deepEqual(checkContent('animations.json', { version: 1, ...animations, animations: [] }), [
    '"animations" must be an object',
  ]);
  assert.deepEqual(checkContent('images.json', { version: 1, images: { a: 1 } }), [
    'image "a" must be an object',
  ]);
  assert.deepEqual(checkContent('sources/people.json', { version: 1 }), [
    '"items" is missing (a list, a JSON array)',
  ]);
  assert.deepEqual(checkContent('sources/people.json', { version: 1, items: [{}, 'x'] }), [
    'item 2 must be an object',
  ]);
  // every file says its shape's version
  assert.deepEqual(checkContent('sources/people.json', []), ['must be an object, not an array']);
  assert.deepEqual(checkContent('site.json', { name: 'S', url: 'u' }), [
    '"version" must be 1 (the content\'s shape)',
  ]);
  assert.deepEqual(
    checkContent('pages/pag-lyos.json', {
      version: 1,
      kind: 'page',
      id: 'pag-t042',
      sections: {},
    }),
    ['"sections" must be an array, not an object'],
  );
  // no main widget: it builds no pages (a warning, routes.js), it still saves
  assert.equal(
    checkContent('pages/pag-gk6t.json', { version: 1, kind: 'page', id: 'pag-t043' })
      .length,
    0,
  );
  assert.deepEqual(
    checkContent('pages/pag-gk6t.json', {
      version: 1,
      kind: 'page',
      id: 'pag-t044',
      main: 'wdg-main',
    }),
    [],
  );
});

test('save: rejects bad shapes and writes nothing', () => {
  const root = tree();
  const before = read(root, 'pages/pag-t041.json');
  const r = save(root, {
    'pages/pag-t041.json': { version: 1, kind: 'page', id: 'pag-t041' },
    'animations.json': [],
  });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /content\/animations\.json: must be an object/);
  assert.equal(read(root, 'pages/pag-t041.json'), before);
  assert.equal(save(root, { 'settings/nope.json': {} }).status, 400);
  assert.equal(save(root, { '../package.json': {} }).status, 400);
  assert.equal(save(root, {}).status, 400);
  assert.equal(save(root, null).status, 400);
});

test('save: writes every file, formatted, with no temporary files left', () => {
  const root = tree();
  let writes = 0;
  const r = save(
    root,
    { 'pages/pag-t041.json': { version: 1, kind: 'page', id: 'pag-t041' } },
    () => writes++,
  );
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.written, ['pages/pag-t041.json']);
  assert.equal(writes, 1);
  assert.equal(
    read(root, 'pages/pag-t041.json'),
    '{ "version": 1, "kind": "page", "id": "pag-t041" }\n',
  );
  assert.deepEqual(fs.readdirSync(path.join(root, 'content/en', 'pages')), ['pag-t041.json']);
});

test('theme.json: read as { "version": 1 } until Save makes it; empty sections left out', () => {
  const root = tree();
  const file = path.join(root, 'content/theme.json');
  assert.equal(fs.existsSync(file), false);
  assert.deepEqual(readContentFiles(root)['theme.json'], { version: 1 });
  // a bad value: nothing written
  assert.equal(save(root, { 'theme.json': { version: 1, color: { brand: 'red' } } }).status, 400);
  assert.equal(fs.existsSync(file), false);
  const r = save(root, {
    'theme.json': { version: 1, color: { brand: '#cc2020' }, typography: { heading: {} }, layout: {} },
  });
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(read(root, 'theme.json')), { version: 1, color: { brand: '#cc2020' } });
  assert.deepEqual(readContentFiles(root)['theme.json'], { version: 1, color: { brand: '#cc2020' } });
  // saved in the Theme area's order: color, typography, layout
  assert.equal(
    save(root, { 'theme.json': { version: 1, layout: { containedCols: 96 }, color: { brand: '#cc2020' } } })
      .status,
    200,
  );
  assert.deepEqual(Object.keys(JSON.parse(read(root, 'theme.json'))), ['version', 'color', 'layout']);
  // no other root file is made by Save
  assert.equal(save(root, { 'header.json': { version: 1 } }).status, 400);
  assert.equal(fs.existsSync(path.join(root, 'content/header.json')), false);
});

test('writeFileAtomic: replaces the file in one step; a failed write keeps the old file', () => {
  const dir = tempDir('atomic-');
  const file = path.join(dir, 'a.json');
  fs.writeFileSync(file, 'old');
  writeFileAtomic(file, 'new');
  assert.equal(fs.readFileSync(file, 'utf8'), 'new');
  // the target is a folder: the rename fails, the temp file is cleaned up
  fs.mkdirSync(path.join(dir, 'b.json'));
  fs.writeFileSync(path.join(dir, 'b.json', 'x'), '');
  assert.throws(() => writeFileAtomic(path.join(dir, 'b.json'), 'new'));
  assert.deepEqual(fs.readdirSync(dir).sort(), ['a.json', 'b.json']);
});

test('site.json with only name and url builds every page', async () => {
  const { buildRoutes } = await import('../src/render/routes.js');
  const { renderRoute } = await import('../src/render/render.js');
  const files = {
    'pages/pag-t048.json': { version: 1, kind: 'page', id: 'pag-t048' },
    'pages/pag-t049.json': { version: 1, kind: 'page', id: 'pag-t049' },
    'pages/pag-t050.json': { version: 1, kind: 'page', id: 'pag-t050' },
    'pages/pag-t051.json': { version: 1, kind: 'page', id: 'pag-t051' },
    'routes.json': {
      version: 1,
      routes: { '/': 'pag-t048', '/about/': 'pag-t049', '/photography/': 'pag-t050', '/404/': 'pag-t051' },
    },
  };
  const content = loadContent(tree(files));
  for (const route of buildRoutes(content).routes) {
    const { body } = renderRoute(route, content);
    assert.match(body, /<footer|data-router-view/);
  }
});

test('formatJSON is Prettier-clean for arrays of every shape (fixtures)', async () => {
  const prettier = await import('prettier');
  const { formatJSON } = await import('../src/editor/lib/json-format.js');
  const options = await prettier.resolveConfig(path.join(SITE_A, 'content/en/pages/pag-boha.json'));
  const cases = [
    [],
    [1, 2],
    [{ a: 1 }],
    [{ from: '/people/x/[person]/', to: '/people/' }], // redirects.json with one redirect
    [{ a: 1 }, { b: 2 }],
    [
      { a: 1, b: 2 },
      { c: 1, d: 2 },
    ],
    [[1], [2]],
    [
      [1, 2],
      [3, 4],
    ],
    { r: [{ from: '/a', to: '/b' }], x: [1, 'b'] },
    [{ a: { b: 1 } }],
    // at the width: a line of exactly 100 columns fits as the last entry, not with a comma after
    { v: 1, r: [{ from: `/${'x'.repeat(40)}/[person]/`, to: `/${'y'.repeat(17)}/` }] },
    { v: 1, r: [{ from: `/${'x'.repeat(40)}/[person]/`, to: `/${'y'.repeat(17)}/` }], z: 1 },
  ];
  for (const v of cases) {
    const text = formatJSON(v);
    assert.equal(text, await prettier.format(text, { ...options, parser: 'json' }), text);
  }
});

test('every content file starts with its shape version', async () => {
  const { readContentDir } = await import('../src/cli/content.mjs');
  for (const [file, data] of Object.entries(readContentDir(SITE_A)))
    assert.equal(Object.keys(data)[0] === 'version' && data.version, 1, file);
});

test('formatJSON (what Save writes) is Prettier-clean for every content file', async () => {
  const prettier = await import('prettier');
  const { formatJSON } = await import('../src/editor/lib/json-format.js');
  const { readContentDir } = await import('../src/cli/content.mjs');
  const options = await prettier.resolveConfig(path.join(SITE_A, 'content/en/pages/pag-boha.json'));
  for (const [file, data] of Object.entries(readContentDir(SITE_A))) {
    const text = formatJSON(data);
    const pretty = await prettier.format(text, { ...options, parser: 'json' });
    assert.equal(text, pretty, `content/en/${file}`);
  }
});

test('editor markers: only when rendering for the editor (dev), never in the build', async () => {
  const { buildRoutes } = await import('../src/render/routes.js');
  const { renderRoute } = await import('../src/render/render.js');
  const content = loadContent(SITE_A);
  const home = buildRoutes(content).routes.find((r) => r.path === '/');
  const MARKERS = /data-edit|data-sec|data-widget|data-curtain-edit/;
  const built = renderRoute(home, content);
  assert.doesNotMatch(built.head + built.body, MARKERS);
  assert.match(built.body, /data-anim="/); // animations keep their hooks
  const dev = renderRoute(home, content, { editable: true });
  assert.match(dev.body, /data-edit="pages\/pag-boha\.json#\/sections\/0\/widgets\/0\/title"/);
  assert.match(dev.body, /data-sec="sec-[a-z0-9]+"/);
  assert.match(dev.body, /data-widget="wdg-[a-z0-9]+"/);
  assert.match(dev.body, /data-curtain-edit="/);
});

test('images.json: alt per image, sizes for R2 images', () => {
  const PH = 'images.json';
  assert.deepEqual(
    checkContent(PH, {
      version: 1,
      images: {
        'a/b.jpg': { alt: 'A' },
        'photos/x-1600.webp': { srcset: [{ key: 'k', w: 480 }] },
      },
    }),
    [],
  );
  assert.deepEqual(checkContent(PH, { version: 1, images: { 'a/b.jpg': 'A' } }), [
    'image "a/b.jpg" must be an object',
  ]);
  assert.match(
    checkContent(PH, { version: 1, images: { 'a/b.jpg': { alt: 3 } } })[0],
    /image "a\/b\.jpg": "alt" must be a string/,
  );
  assert.match(
    checkContent(PH, { version: 1, images: { k: { srcset: [{ w: 1 }] } } })[0],
    /needs a "key"/,
  );
});

test('alt text comes from images.json; decorative images and missing alts are empty', async () => {
  const { img, altOf } = await import('../src/render/helpers.js');
  const ctx = { images: { 'a.jpg': { alt: 'A "cat"' } }, media: {}, site: {} };
  assert.match(img(ctx, 'a.jpg'), /alt="A &quot;cat&quot;"/);
  assert.match(img(ctx, 'a.jpg', { decorative: true }), /alt=""/);
  const warn = console.warn;
  const warned = [];
  console.warn = (m) => warned.push(m);
  try {
    assert.equal(altOf(ctx, 'missing.jpg'), '');
  } finally {
    console.warn = warn;
  }
  assert.match(warned.join('\n'), /"missing\.jpg" has no alt text/);
});

test('image library: no alt or credit in pages or sources, every image they use has alt in images.json', () => {
  const content = loadContent(SITE_A);
  const images = content.images;
  const used = [];
  const walk = (v, where) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}/${i}`));
    else if (v && typeof v === 'object')
      for (const [k, x] of Object.entries(v)) {
        assert.ok(k !== 'alt', `${where}/${k}: alt belongs in images.json`);
        assert.ok(k !== 'credit', `${where}/${k}: credits belong in images.json`);
        if (['src', 'image', 'cover'].includes(k) && typeof x === 'string' && x) used.push(x);
        if (k === 'images' && Array.isArray(x))
          used.push(...x.filter((p) => typeof p === 'string' && p));
        walk(x, `${where}/${k}`);
      }
  };
  for (const dir of ['pages', 'sources'])
    for (const f of fs.readdirSync(path.join(SITE_A, 'content/en', dir), { recursive: true }))
      if (f.endsWith('.json'))
        walk(
          JSON.parse(fs.readFileSync(path.join(SITE_A, 'content/en', dir, f), 'utf8')),
          `${dir}/${f}`,
        );
  assert.ok(used.length > 20);
  for (const src of used) assert.ok(images[src]?.alt, `${src} has no alt in images.json`);
});

test('draft: pages render the unsaved edits; only existing, valid files; {} clears', async () => {
  const { draftOp, draftsFor } = await import('../src/editor/server/editor-server.mjs');
  const root = tree();
  const drafts = {};
  const r = draftOp(
    root,
    drafts,
    {
      'pages/pag-t041.json': {
        version: 1,
        kind: 'page',
        id: 'pag-t041',

        sections: [
          {
            id: 'sec-aaaa',
            widgets: [
              {
                id: 'wdg-aaaa',
                type: 'text',
                body: [{ style: 'paragraph', text: [{ t: 'Draft' }] }],
                layout: { base: { col: 1, span: 24, row: 1 } },
              },
            ],
          },
        ],
      },
      'animations.json': [],
      'pages/pag-nope.json': {},
    },
    'tab-a',
  );
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.files, ['pages/pag-t041.json']);
  assert.deepEqual(r.body.skipped, ['animations.json', 'pages/pag-nope.json']);
  const home = (session) => loadContent(root, draftsFor(drafts, session)).pages.home;
  assert.equal(home('tab-a').sections[0].widgets[0].body[0].text[0].t, 'Draft');
  // only that session's preview: no marker, another tab or an unknown one get the saved file
  const saved = { version: 1, kind: 'page', id: 'pag-t041' };
  for (const s of [null, undefined, 'tab-b', '__proto__', 'constructor'])
    assert.deepEqual(home(s), saved);
  // another tab's drafts leave tab-a's alone
  draftOp(root, drafts, {}, 'tab-b');
  assert.equal(home('tab-a').sections[0].widgets[0].body[0].text[0].t, 'Draft');
  draftOp(root, drafts, {}, 'tab-a');
  assert.deepEqual(drafts, {});
  assert.equal(draftOp(root, drafts, null, 'tab-a').status, 400);
  assert.equal(draftOp(root, drafts, {}).status, 400); // no session
  assert.equal(draftOp(root, drafts, {}, '../x').status, 400);
});
