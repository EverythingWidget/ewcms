// A second language (#164 Part 1): site.json `languages`; every language folder holds its texts
// (footer.json, header.json labels by menu item id, site.json texts, routes.json slugs) and the
// shared files hold the structure; the other languages' URLs under /<lang>/; the default
// language (site.json lang). Fixture: test/fixtures/two-languages (nl default, en other;
// pag-home and pag-over in both, pag-alnl only in nl, pag-enly only in en).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_A } from './fixtures/index.mjs';
import { tempDir } from './helpers/temp-dir.mjs';
import { cleanup, document, load, window } from './helpers/dom.mjs';
import { warnings } from '../scripts/test-layout.mjs';
import { contentFilePath, loadContent, readContentDir } from '../src/cli/content.mjs';
import { contentDirOf, languagesOf } from '../src/cli/site-config.mjs';
import { checkContentOf } from '../src/cli/cli.mjs';
import { createLocalDataLayer, save } from '../src/editor/server/local-data-layer.mjs';
import {
  buildRedirects,
  buildRoutes,
  pathsOf,
  renderRoute,
  samePathProblems,
  sitemapXml,
} from '../src/render/render.js';
import { setOtherPaths, sitePaths } from '../src/render/redirects.js';
import { FOOTER, LANG_HEADER, LANG_SITE, contentFromFiles } from '../src/render/files.js';
import staticSite from '../src/cli/vite-plugin-static-site.mjs';

after(cleanup);

const TWO = fileURLToPath(new URL('./fixtures/two-languages', import.meta.url));
const copy = () => {
  const root = tempDir('two-languages-');
  fs.cpSync(TWO, root, { recursive: true });
  return root;
};
const abs = (root, file) => path.join(root, 'content', file);
const readJson = (root, file) => JSON.parse(fs.readFileSync(abs(root, file), 'utf8'));
const edit = (root, file, fn) =>
  fs.writeFileSync(
    abs(root, file),
    JSON.stringify(fn(fs.existsSync(abs(root, file)) ? readJson(root, file) : { version: 1 })),
  );
/** fn's result, its console warnings left out (the English menu links to a Dutch-only page). */
const quietly = (fn) => warnings(fn)[0];
const routesOf = (root, lang) => quietly(() => buildRoutes(loadContent(root, {}, lang)).routes);
const pageOf = (root, lang, id, opts) =>
  quietly(() => {
    const content = loadContent(root, {}, lang);
    const route = buildRoutes(content).routes.find((r) => r.id === id);
    return renderRoute(route, content, opts);
  });

/** The build (closeBundle) of `root` into dist/, from a stand-in for Vite's bundled shell. */
async function build(root) {
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.copyFileSync(new URL('../index.html', import.meta.url), path.join(root, 'dist/index.html'));
  const plugin = staticSite();
  plugin.config({ root });
  const logger = { info() {}, warn() {}, error() {} };
  plugin.configResolved({
    root,
    command: 'build',
    mode: 'production',
    logger,
    build: { outDir: 'dist' },
  });
  await quietly(() => plugin.closeBundle());
  return (f) => path.join(root, 'dist', f);
}

test('a one-language site: languages is [lang], no prefix, its texts in its language folder', () => {
  assert.deepEqual(languagesOf(SITE_A), ['en']);
  assert.deepEqual(readContentDir(SITE_A, 'en'), readContentDir(SITE_A));
  const content = loadContent(SITE_A);
  assert.equal(content.prefix, undefined);
  assert.equal(content.otherPaths, undefined);
  assert.equal(content.site.name, 'Eeliya Rasta');
  assert.equal(content.header.header[0].label, 'Home');
  assert.ok(!fs.existsSync(path.join(SITE_A, 'content/footer.json')));
  assert.ok(fs.existsSync(path.join(SITE_A, 'content/en/footer.json')));
  assert.ok(routesOf(SITE_A).every((r) => !r.path.startsWith('/en/')));
});

test('languages: the default language (lang) first, each with its folder', () => {
  assert.deepEqual(languagesOf(TWO), ['nl', 'en']);
  assert.equal(contentDirOf(TWO), path.join(TWO, 'content/nl'));
  assert.equal(contentDirOf(TWO, 'en'), path.join(TWO, 'content/en'));
});

test('routes: the default language at the root, the other under /en/, each with its lang', () => {
  const nl = routesOf(TWO, 'nl');
  const en = routesOf(TWO, 'en');
  assert.deepEqual(
    nl.map((r) => r.path),
    ['/', '/alleen-nl/', '/over-ons/', '/404/'],
  );
  assert.deepEqual(
    en.map((r) => r.path),
    ['/en/', '/en/only-english/', '/en/over-ons/'],
  );
  assert.ok(nl.every((r) => r.lang === 'nl'));
  assert.ok(en.every((r) => r.lang === 'en'));
});

test('a page missing in a language has no route there and no warning; only the default language has a 404', () => {
  const { routes, warnings: found } = buildRoutes(loadContent(TWO, {}, 'en'));
  assert.ok(!routes.some((r) => r.pid === 'pag-alnl'));
  assert.ok(!routes.some((r) => r.out === '404.html'));
  assert.deepEqual(found, []);
  assert.ok(!routesOf(TWO, 'nl').some((r) => r.pid === 'pag-enly'));
});

test('a language’s routes.json slugs: /en/about-us/, links follow, pages not listed keep the shared slug', () => {
  const root = copy();
  edit(root, 'en/routes.json', () => ({ version: 1, slugs: { 'pag-over': 'about-us' } }));
  const en = routesOf(root, 'en');
  assert.ok(en.some((r) => r.path === '/en/about-us/' && r.pid === 'pag-over'));
  assert.ok(en.some((r) => r.path === '/en/only-english/'));
  assert.ok(!en.some((r) => r.path === '/en/over-ons/'));
  assert.match(pageOf(root, 'en', 'home').body, /href="\/en\/about-us\/"/);
  assert.ok(routesOf(root, 'nl').some((r) => r.path === '/over-ons/'));
});

test('the menu: the shared structure, each language’s labels by item id; the logo links to the language’s home', () => {
  const root = copy();
  edit(root, 'header.json', (d) => ({ ...d, rows: 2 }));
  const en = loadContent(root, {}, 'en');
  assert.deepEqual(
    en.header.header.map((it) => [it.id, it.label]),
    [
      ['mn-home', 'Home'],
      ['mn-over', 'About us'],
      ['mn-alnl', 'Dutch only'],
    ],
  );
  assert.equal(en.header.rows, 2);
  const body = pageOf(root, 'en', 'home').body;
  assert.match(body, />About us</);
  assert.doesNotMatch(body, />Over ons</);
  assert.match(body, /class="header__logo" href="\/en\/"/);
  assert.match(body, /href="mailto:hallo@studiotwee\.nl"[^>]*><span>Email</);
  const nl = pageOf(root, 'nl', 'home').body;
  assert.match(nl, />Over ons</);
  assert.match(nl, /class="header__logo" href="\/"/);
  assert.match(nl, /><span>Mail</);
});

test('the CTA shows only when its language gives it a label', () => {
  const root = copy();
  edit(root, 'en/header.json', (d) => ({ ...d, cta: undefined }));
  assert.doesNotMatch(pageOf(root, 'en', 'home').body, /nav__cta/);
  assert.match(pageOf(root, 'nl', 'home').body, /nav__cta/);
});

test('the footer comes from the language’s footer.json', () => {
  assert.match(pageOf(TWO, 'en', 'home').body, /<footer[\s\S]*Get in touch/);
  assert.match(pageOf(TWO, 'nl', 'home').body, /<footer[\s\S]*Neem contact op/);
});

test('site texts, <html lang> and the built-in UI texts follow the language', () => {
  const en = loadContent(TWO, {}, 'en');
  assert.equal(en.site.lang, 'en');
  assert.equal(en.site.name, 'Studio Two');
  assert.equal(en.site.title, 'Studio Two: design');
  assert.equal(en.site.description, 'A small design studio.');
  assert.equal(en.site.url, 'https://studiotwee.nl');
  const over = routesOf(TWO, 'en').find((r) => r.id === 'over-ons');
  assert.equal(over.title, 'About us | Studio Two');
  assert.equal(over.description, 'A small design studio.');
  assert.equal(pageOf(TWO, 'en', 'home').lang, 'en');
  assert.equal(pageOf(TWO, 'nl', 'home').lang, 'nl');
  assert.match(pageOf(TWO, 'en', 'home').body, />Accept</);
  assert.match(pageOf(TWO, 'nl', 'home').body, />Accepteren</);
});

test('a text key left in a shared file is ignored, with one warning', () => {
  const files = {
    'site.json': { version: 1, url: 'https://x.nl', name: 'Stray', title: 'Stray' },
    [LANG_SITE]: { version: 1, name: 'Kept' },
    'header.json': { version: 1, header: [{ id: 'mn-stry', label: 'Stray', page: 'pag-home' }] },
    [LANG_HEADER]: { version: 1, labels: { 'mn-stry': 'Home' } },
  };
  const [content, seen] = warnings(() => contentFromFiles(files));
  assert.equal(content.site.name, 'Kept');
  assert.equal(content.site.title, undefined);
  assert.equal(content.header.header[0].label, 'Home');
  assert.equal(seen.filter((w) => /site\.json: "name", "title": text goes in/.test(w)).length, 1);
  assert.equal(seen.filter((w) => /header\.json: "label": text goes in/.test(w)).length, 1);
});

test('the sitemap lists every language; the default language knows the other languages’ paths', () => {
  const contents = ['nl', 'en'].map((l) => loadContent(TWO, {}, l));
  const xml = sitemapXml(
    quietly(() => contents.flatMap((c) => buildRoutes(c).routes)),
    contents[0].site.url,
  );
  for (const p of ['/', '/over-ons/', '/en/', '/en/over-ons/', '/en/only-english/'])
    assert.ok(xml.includes(`<loc>https://studiotwee.nl${p}</loc>`), p);
  const paths = pathsOf(contents[0]);
  assert.ok(paths.has('/en/over-ons/') && paths.has('/over-ons/'));
  assert.deepEqual(buildRedirects([{ from: '/x/', to: '/en/over-ons/' }], paths).warnings, []);
});

test('a redirect to an English page passes ewcms check, and the editor keeps it', async () => {
  const root = copy();
  const redirects = [
    { from: '/oud/', to: '/over-ons/' },
    { from: '/old/', to: '/en/over-ons/' },
  ];
  edit(root, 'routes.json', (d) => ({ ...d, redirects }));
  assert.deepEqual(await quietly(() => checkContentOf(root)), []);
  const loaded = createLocalDataLayer(root).load();
  assert.ok(loaded.otherPaths.includes('/en/over-ons/'));
  setOtherPaths(loaded.otherPaths);
  try {
    const paths = sitePaths(loaded.files);
    assert.ok(paths.has('/en/over-ons/'));
    assert.deepEqual(buildRedirects(redirects, paths).warnings, []);
  } finally {
    setOtherPaths([]);
  }
  const saved = save(root, { 'routes.json': readJson(root, 'routes.json') });
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  assert.deepEqual(readJson(root, 'routes.json').redirects, redirects);
});

test('the build: the default language in dist/, the other in dist/en/, one sitemap, the shared _redirects', async () => {
  const at = await build(copy());
  for (const f of [
    'index.html',
    'over-ons/index.html',
    'en/index.html',
    'en/over-ons/index.html',
    'en/only-english/index.html',
    '404.html',
  ])
    assert.ok(fs.existsSync(at(f)), f);
  assert.ok(!fs.existsSync(at('en/404.html')));
  assert.match(fs.readFileSync(at('en/index.html'), 'utf8'), /<html lang="en"/);
  assert.match(fs.readFileSync(at('index.html'), 'utf8'), /<html lang="nl"/);
  assert.match(fs.readFileSync(at('sitemap.xml'), 'utf8'), /studiotwee\.nl\/en\/over-ons\//);
  assert.equal(
    fs.readFileSync(at('_redirects'), 'utf8'),
    '/oud/ /over-ons/ 301\n/oud /over-ons/ 301\n',
  );
});

test('two routes at the same path are a build error, never one written over the other', async () => {
  const root = copy();
  // the Dutch-only page at slug "en": the English home's URL
  edit(root, 'routes.json', (d) => {
    delete d.routes['/alleen-nl/'];
    return { ...d, routes: { ...d.routes, '/en/': 'pag-alnl' } };
  });
  const routes = ['nl', 'en'].flatMap((l) => routesOf(root, l));
  assert.deepEqual(samePathProblems(routes), [
    '/en/ is the URL of pages/pag-alnl.json (nl) and pages/pag-home.json (en): give one of them another slug',
  ]);
  await assert.rejects(build(root), /Route problems:[\s\S]*\/en\/ is the URL of/);
  assert.ok(!fs.existsSync(path.join(root, 'dist/en/index.html')));
});

test('default language: lang en puts the en pages at the root and the nl pages under /nl/, no other file changed', () => {
  const root = copy();
  edit(root, 'site.json', (d) => ({ ...d, lang: 'en' }));
  assert.deepEqual(languagesOf(root), ['en', 'nl']);
  assert.deepEqual(
    routesOf(root, 'en').map((r) => [r.path, r.lang]),
    [
      ['/', 'en'],
      ['/only-english/', 'en'],
      ['/over-ons/', 'en'],
      ['/404/', 'en'],
    ],
  );
  assert.deepEqual(
    routesOf(root, 'nl').map((r) => r.path),
    ['/nl/', '/nl/alleen-nl/', '/nl/over-ons/'],
  );
  assert.equal(loadContent(root, {}, 'en').site.title, 'Studio Two: design');
  assert.equal(loadContent(root, {}, 'nl').site.title, 'Studio Twee: ontwerp');
  assert.match(pageOf(root, 'nl', 'home').body, /class="header__logo" href="\/nl\/"/);
});

test('editor: menu labels, the footer and site texts are written to the default language’s folder', () => {
  const root = copy();
  assert.equal(contentFilePath(root, LANG_HEADER), abs(root, 'nl/header.json'));
  assert.equal(contentFilePath(root, LANG_SITE), abs(root, 'nl/site.json'));
  assert.equal(contentFilePath(root, FOOTER), abs(root, 'nl/footer.json'));
  const { files } = createLocalDataLayer(root).load();
  assert.equal(files[LANG_HEADER].labels['mn-over'], 'Over ons');
  assert.equal(files[LANG_SITE].name, 'Studio Twee');
  assert.equal(files['site.json'].name, undefined);
  const labels = { ...files[LANG_HEADER].labels, 'mn-over': 'Wie we zijn' };
  const r = save(root, {
    [LANG_HEADER]: { ...files[LANG_HEADER], labels },
    [LANG_SITE]: { ...files[LANG_SITE], title: 'Nieuw' },
    [FOOTER]: { version: 1, sections: [] },
    'header.json': { ...files['header.json'], rows: 2 },
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(readJson(root, 'nl/header.json').labels['mn-over'], 'Wie we zijn');
  assert.equal(readJson(root, 'nl/site.json').title, 'Nieuw');
  assert.deepEqual(readJson(root, 'nl/footer.json').sections, []);
  assert.equal(readJson(root, 'header.json').rows, 2);
  assert.ok(!fs.existsSync(abs(root, 'footer.json')));
  // the English files stay as they were
  assert.equal(readJson(root, 'en/header.json').labels['mn-over'], 'About us');
});

test('editor: a site without its language texts yet gets them on the first edit', () => {
  const root = copy();
  fs.rmSync(abs(root, 'nl/site.json'));
  fs.rmSync(abs(root, 'nl/header.json'));
  const { files } = createLocalDataLayer(root).load();
  assert.deepEqual(files[LANG_SITE], { version: 1 });
  assert.deepEqual(files[LANG_HEADER], { version: 1 });
  const r = save(root, { [LANG_SITE]: { version: 1, name: 'Studio Twee' } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(readJson(root, 'nl/site.json').name, 'Studio Twee');
});

test('editor: a menu label is marked as the language’s header.json label by item id', () => {
  const body = pageOf(TWO, 'nl', 'home', { editable: true }).body;
  assert.match(body, /data-edit="lang\/header\.json#\/labels\/mn-over"/);
  assert.match(body, /data-edit="lang\/header\.json#\/cta\/label"/);
});

test('Site settings: "Default language", offering only the listed languages', async () => {
  const { Component, mount, unmount, flushSync } = await load('SiteSettingsPanel.svelte');
  globalThis.CSS ??= { escape: (s) => s };
  globalThis.ResizeObserver ??= class {
    observe() {}
    disconnect() {}
  };
  globalThis.innerWidth ??= 1280;
  globalThis.innerHeight ??= 844;
  window.Element.prototype.scrollIntoView ??= () => {};
  globalThis.addEventListener ??= () => {};
  globalThis.removeEventListener ??= () => {};
  const shown = async (site) => {
    const at = (p) =>
      p
        .split('/')
        .filter(Boolean)
        .reduce((o, k) => o?.[k], site);
    const live = {
      get: (file, p) => (file === 'site.json' ? at(p) : undefined),
      changed: () => false,
      store: { set() {} },
      files: { 'site.json': site },
    };
    const target = document.createElement('div');
    document.body.append(target);
    const app = mount(Component, { target, props: { live, actions: [] } });
    flushSync();
    const select = target.querySelector('[id$="-lang"]');
    const label = target.querySelector(`label[for="${select.id}"]`).textContent.trim();
    select.click();
    flushSync();
    await new Promise((r) => setTimeout(r, 0));
    flushSync();
    const options = [...document.querySelectorAll('[role="option"]')].map((o) =>
      o.textContent.trim(),
    );
    unmount(app);
    target.remove();
    return { label, options };
  };
  const two = await shown({ version: 1, url: 'https://s.nl', lang: 'nl', languages: ['nl', 'en'] });
  assert.equal(two.label, 'Default language');
  assert.equal(two.options.length, 2);
  assert.match(two.options[0], /Nederlands/);
  assert.match(two.options[1], /English/);
  const one = await shown({ version: 1, url: 'https://s.nl', lang: 'nl' });
  assert.equal(one.label, 'Language');
  assert.ok(one.options.length > 2);
});

test('dev server: /en/ pages come from the en folder, with no edit markers', async () => {
  const plugin = staticSite();
  plugin.config({ root: TWO });
  const logger = { info() {}, warn() {}, error() {} };
  plugin.configResolved({ root: TWO, command: 'serve', mode: 'development', logger, envDir: TWO });
  const uses = [];
  plugin.configureServer({
    middlewares: { use: (...args) => uses.push(args) },
    watcher: {
      add() {},
      on() {
        return this;
      },
    },
    moduleGraph: { getModuleById() {} },
    ws: { send() {} },
    ssrLoadModule: (id) => import(id.replace(/^\/@fs/, '')),
    transformIndexHtml: async (url, html) => html,
  });
  const serve = uses.at(-1)[0];
  const get = async (url) => {
    const res = {
      setHeader() {},
      writeHead() {},
      end(body) {
        this.body = body;
      },
    };
    await quietly(() =>
      serve({ method: 'GET', url, headers: { accept: 'text/html' } }, res, (err) => {
        throw err || new Error(`${url}: not served`);
      }),
    );
    return res;
  };
  const nl = await get('/over-ons/');
  assert.match(nl.body, /data-edit=/);
  assert.match(nl.body, /<html lang="nl"/);
  const en = await get('/en/over-ons/');
  assert.equal(en.statusCode, 200);
  assert.doesNotMatch(en.body, /data-edit=/);
  assert.match(en.body, /<html lang="en"/);
  assert.match(en.body, />About us</);
  assert.equal((await get('/en/alleen-nl/')).statusCode, 404);
});
