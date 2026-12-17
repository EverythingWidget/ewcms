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
import { paramPage, warnings } from '../scripts/test-layout.mjs';
import { contentFilePath, loadContent, readContentDir } from '../src/cli/content.mjs';
import { contentDirOf, languagesOf } from '../src/cli/site-config.mjs';
import { checkContentOf } from '../src/cli/cli.mjs';
import { createLocalDataLayer, save } from '../src/editor/server/local-data-layer.mjs';
import {
  attachAlternates,
  buildRedirects,
  buildRoutes,
  languagePathProblems,
  pathsOf,
  renderRoute,
  samePathProblems,
  sitemapXml,
} from '../src/render/render.js';
import { sitePaths } from '../src/render/redirects.js';
import { pagesOp } from '../src/editor/server/pages-ops.mjs';
import {
  FOOTER,
  LANG_HEADER,
  LANG_SITE,
  contentFromFiles,
  slugOfPage,
} from '../src/render/files.js';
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
const edit = (root, file, fn) => (
  fs.mkdirSync(path.dirname(abs(root, file)), { recursive: true }),
  fs.writeFileSync(
    abs(root, file),
    JSON.stringify(fn(fs.existsSync(abs(root, file)) ? readJson(root, file) : { version: 1 })),
  )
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
  // the other languages' paths are passed in, never kept between calls
  assert.ok(!sitePaths(loaded.files).has('/en/over-ons/'));
  const paths = sitePaths(loaded.files, loaded.otherPaths);
  assert.ok(paths.has('/en/over-ons/'));
  assert.deepEqual(buildRedirects(redirects, paths).warnings, []);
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

// The review of #197 (#164 comment 7768039239) and the menu fallback (comment 7768223138).

const checked = (root) => quietly(() => checkContentOf(root));

test('bug 1: ewcms check refuses a menu item with no label in the default language, or with no id', async () => {
  const root = copy();
  edit(root, 'nl/header.json', (d) => ({ ...d, labels: { ...d.labels, 'mn-over': undefined } }));
  assert.match(
    (await checked(root)).join('\n'),
    /content\/nl\/header\.json: no label for menu item mn-over \(header item 2 of content\/header\.json\)/,
  );
  const other = copy();
  edit(other, 'header.json', (d) => ({
    ...d,
    header: [{ page: 'pag-home' }, ...d.header.slice(1)],
  }));
  assert.match(
    (await checked(other)).join('\n'),
    /content\/header\.json: header item 1 needs an "id"/,
  );
});

test('bug 1: in another language a menu item with no label is left out with a warning, never an empty link', () => {
  const root = copy();
  edit(root, 'en/header.json', (d) => ({ ...d, labels: { ...d.labels, 'mn-over': undefined } }));
  const [out, seen] = warnings(() => {
    const content = loadContent(root, {}, 'en');
    return renderRoute(
      buildRoutes(content).routes.find((r) => r.id === 'home'),
      content,
    );
  });
  assert.doesNotMatch(out.body, /<span><\/span><\/a>/);
  assert.doesNotMatch(out.body, /href="\/en\/over-ons\/" data-nav/);
  assert.match(
    seen.join('\n'),
    /content\/en\/header\.json: no label for menu item mn-over: left out of the menu/,
  );
});

test('bug 2: a path whose first part is a language code fails ewcms check and the build', async () => {
  const root = copy();
  edit(root, 'routes.json', (d) => {
    delete d.routes['/alleen-nl/'];
    return { ...d, routes: { ...d.routes, '/en/extra/': 'pag-alnl' } };
  });
  const message =
    /\/en\/extra\/ \(pages\/pag-alnl\.json, nl\): its first part "en" is a language code/;
  assert.match((await checked(root)).join('\n'), message);
  await assert.rejects(build(root), message);
  // a top-level slug "en" is the English home's URL: check says so too, not only the build
  const top = copy();
  edit(top, 'routes.json', (d) => {
    delete d.routes['/alleen-nl/'];
    return { ...d, routes: { ...d.routes, '/en/': 'pag-alnl' } };
  });
  assert.match(
    (await checked(top)).join('\n'),
    /\/en\/ is the URL of pages\/pag-alnl\.json \(nl\) and pages\/pag-home\.json \(en\)/,
  );
  // a language's own slug too
  const slug = copy();
  edit(slug, 'en/routes.json', () => ({ version: 1, slugs: { 'pag-over': 'nl/about' } }));
  const en = routesOf(slug, 'en');
  assert.deepEqual(languagePathProblems(en, ['nl', 'en']), [
    '/en/nl/about/ (pages/pag-over.json, en): its first part "nl" is a language code, the start of that language\'s URLs: give the page another slug',
  ]);
  assert.match((await checked(slug)).join('\n'), /\/en\/nl\/about\//);
  // one language: no language prefixes to clash with
  assert.deepEqual(languagePathProblems(routesOf(SITE_A), ['en']), []);
});

test('bug 3: removing a menu item or deleting its page drops its labels from every language', () => {
  const root = copy();
  const { files } = createLocalDataLayer(root).load();
  const header = {
    ...files['header.json'],
    header: files['header.json'].header.filter((it) => it.id !== 'mn-alnl'),
  };
  const labels = { ...files[LANG_HEADER].labels };
  delete labels['mn-alnl'];
  const r = save(root, { 'header.json': header, [LANG_HEADER]: { ...files[LANG_HEADER], labels } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(readJson(root, 'en/header.json').labels['mn-alnl'], undefined);
  assert.equal(readJson(root, 'en/header.json').labels['mn-over'], 'About us');
  // a deleted page unlinks its item: its labels go in both languages, its English page file stays
  const del = copy();
  edit(del, 'en/header.json', (d) => ({
    ...d,
    labels: { ...d.labels, 'mn-over.all': 'All of us' },
  }));
  const res = quietly(() => pagesOp(del, { op: 'delete', id: 'pag-over' }));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.ok(!readJson(del, 'header.json').header.some((it) => it.id === 'mn-over'));
  assert.equal(readJson(del, 'nl/header.json').labels['mn-over'], undefined);
  assert.equal(readJson(del, 'en/header.json').labels['mn-over'], undefined);
  assert.equal(readJson(del, 'en/header.json').labels['mn-over.all'], undefined);
  assert.ok(fs.existsSync(abs(del, 'en/pages/pag-over.json')));
});

test('bug 4: a text key left in a shared file gives one warning, however many languages', () => {
  const root = copy();
  edit(root, 'site.json', (d) => ({ ...d, jobTitle: 'Studio' }));
  const [, seen] = warnings(() => ['nl', 'en'].forEach((l) => loadContent(root, {}, l)));
  const stray = seen.filter((w) => /content\/site\.json: "jobTitle"/.test(w));
  assert.equal(stray.length, 1);
  assert.match(
    stray[0],
    /text goes in each language's own site\.json \(content\/<lang>\/site\.json\); ignored/,
  );
});

test('bug 5: renaming a page whose slug is the default language’s own writes that routes.json', () => {
  const root = copy();
  edit(root, 'nl/routes.json', () => ({ version: 1, slugs: { 'pag-over': 'wie-wij-zijn' } }));
  assert.ok(routesOf(root, 'nl').some((r) => r.path === '/wie-wij-zijn/'));
  const res = quietly(() => pagesOp(root, { op: 'slug', id: 'pag-over', slug: 'team' }));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(readJson(root, 'nl/routes.json').slugs['pag-over'], 'team');
  assert.ok(readJson(root, 'routes.json').routes['/over-ons/'], 'the shared slug stays');
  assert.ok(routesOf(root, 'nl').some((r) => r.path === '/team/' && r.pid === 'pag-over'));
  assert.ok(
    routesOf(root, 'en').some((r) => r.path === '/en/over-ons/'),
    'English keeps its URL',
  );
  assert.deepEqual(
    readJson(root, 'routes.json').redirects.find((r) => r.from === '/wie-wij-zijn/'),
    { from: '/wie-wij-zijn/', to: '/team/' },
  );
});

test('bug 6: a rename moves the other languages’ paths too: their old URLs redirect, redirects to them follow', () => {
  const root = copy();
  edit(root, 'routes.json', (d) => ({
    ...d,
    redirects: [...d.redirects, { from: '/old-en/', to: '/en/over-ons/' }],
  }));
  const res = quietly(() => pagesOp(root, { op: 'slug', id: 'pag-over', slug: 'wie-we-zijn' }));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.ok(routesOf(root, 'en').some((r) => r.path === '/en/wie-we-zijn/'));
  const redirects = readJson(root, 'routes.json').redirects;
  assert.ok(redirects.some((r) => r.from === '/over-ons/' && r.to === '/wie-we-zijn/'));
  assert.ok(redirects.some((r) => r.from === '/en/over-ons/' && r.to === '/en/wie-we-zijn/'));
  assert.ok(redirects.some((r) => r.from === '/old-en/' && r.to === '/en/wie-we-zijn/'));
  // the editor's next load has the new paths
  const loaded = createLocalDataLayer(root).load();
  assert.ok(loaded.otherPaths.includes('/en/wie-we-zijn/'));
  assert.ok(!loaded.otherPaths.includes('/en/over-ons/'));
});

test('bug 7: a one-language site in the new layout renders the pages, menu, footer and head the old default-site did', () => {
  // test/fixtures/default-site-render.json: main's engine on default-site in the old layout
  // (shared footer.json, menu labels and site texts), before #164
  const before = JSON.parse(
    fs.readFileSync(new URL('./fixtures/default-site-render.json', import.meta.url), 'utf8'),
  );
  const root = fileURLToPath(new URL('../default-site', import.meta.url));
  const content = loadContent(root);
  const now = {};
  quietly(() => {
    for (const r of buildRoutes(content).routes) {
      if (r.redirect) continue;
      const { head, body, lang } = renderRoute(r, content);
      now[r.path] = { head, body, lang };
    }
  });
  assert.deepEqual(Object.keys(now), Object.keys(before));
  for (const p of Object.keys(before)) assert.deepEqual(now[p], before[p], p);
});

test('menu: in another language a page it has no file of links to its default-language URL, with no warning', () => {
  const [out, seen] = warnings(() => {
    const content = loadContent(TWO, {}, 'en');
    return renderRoute(
      buildRoutes(content).routes.find((r) => r.id === 'home'),
      content,
    );
  });
  // the English label, the Dutch page's URL
  assert.match(
    out.body,
    /<a class="nav__item" href="\/alleen-nl\/" data-nav="\/alleen-nl\/"><span>Dutch only<\/span><\/a>/,
  );
  assert.match(
    out.body,
    /<a class="mmenu__big" href="\/alleen-nl\/"[^>]*><span>Dutch only<\/span>/,
  );
  assert.ok(!seen.some((w) => /\[links\].*pag-alnl/.test(w)), seen.join('\n'));
});

test('menu: a dropdown link to a page in no language keeps "#" and the warning', () => {
  const root = copy();
  edit(root, 'header.json', (d) => ({
    ...d,
    header: [
      ...d.header.slice(0, 2),
      { ...d.header[2], children: [{ id: 'mn-gone', page: 'pag-gone' }] },
    ],
  }));
  edit(root, 'en/header.json', (d) => ({ ...d, labels: { ...d.labels, 'mn-gone': 'Gone' } }));
  const [out, seen] = warnings(() => {
    const content = loadContent(root, {}, 'en');
    return renderRoute(
      buildRoutes(content).routes.find((r) => r.id === 'home'),
      content,
    );
  });
  assert.match(out.body, /<a class="dropdown__head" href="#"><span>Gone<\/span>/);
  assert.match(seen.join('\n'), /\[links\].*"Gone" points at page "pag-gone", which is no page/);
});

// The editor problems of the review of #197 (#164 comment 7769171315).

test('Set as home: a redirect from the page’s own slug; the old home page’s own slug is its URL', () => {
  const root = copy();
  edit(root, 'nl/routes.json', () => ({
    version: 1,
    slugs: { 'pag-over': 'wie-wij-zijn', 'pag-home': 'begin' },
  }));
  const res = quietly(() => pagesOp(root, { op: 'home', id: 'pag-over' }));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  const redirects = readJson(root, 'routes.json').redirects;
  assert.ok(
    redirects.some((r) => r.from === '/wie-wij-zijn/' && r.to === '/'),
    JSON.stringify(redirects),
  );
  assert.ok(redirects.some((r) => r.from === '/en/over-ons/' && r.to === '/en/'));
  assert.ok(
    !redirects.some((r) => r.from === '/over-ons/'),
    'not from its shared slug: no page was there',
  );
  // the old home page: at its own slug, which the toast names
  assert.equal(res.body.oldHome, 'begin');
  assert.ok(routesOf(root, 'nl').some((r) => r.path === '/begin/' && r.pid === 'pag-home'));
});

test('the editor refuses a slug that starts with a language code, or that another page uses as its own', () => {
  const root = copy();
  edit(root, 'nl/routes.json', () => ({ version: 1, slugs: { 'pag-alnl': 'team' } }));
  const op = (body) => quietly(() => pagesOp(root, body));
  for (const slug of ['en', 'nl', 'en/extra']) {
    const r = op({ op: 'slug', id: 'pag-over', slug });
    assert.equal(r.status, 400, slug);
    assert.match(r.body.error, /is a language code/, slug);
    assert.match(op({ op: 'add', slug, title: 'X' }).body.error, /is a language code/, slug);
  }
  // a page with its own slug too
  assert.match(op({ op: 'slug', id: 'pag-alnl', slug: 'en' }).body.error, /is a language code/);
  // "team" is pag-alnl's own slug: its URL
  assert.match(op({ op: 'slug', id: 'pag-over', slug: 'team' }).body.error, /\/team\/ is taken/);
  assert.match(op({ op: 'add', slug: 'team', title: 'Team' }).body.error, /\/team\/ is taken/);
  // and its shared slug stays taken: the other languages' URLs
  assert.match(op({ op: 'add', slug: 'alleen-nl', title: 'X' }).body.error, /taken/);
  // a duplicate skips a slug another page uses as its own
  edit(root, 'nl/routes.json', () => ({ version: 1, slugs: { 'pag-alnl': 'over-ons-copy' } }));
  const dup = op({ op: 'duplicate', id: 'pag-over' });
  assert.equal(dup.status, 200, JSON.stringify(dup.body));
  assert.equal(dup.body.slug, 'over-ons-copy-2');
  // a one-language site may use "en"
  const one = tempDir('one-language-');
  fs.cpSync(SITE_A, one, { recursive: true });
  assert.equal(quietly(() => pagesOp(one, { op: 'add', slug: 'en', title: 'En' })).status, 200);
});

// The home page's own slug (#164 comment 7770828598): "/" for now, its URL again later.

test('the home page’s own slug stays taken: add and rename refuse it, and check passes after the home page changes', async () => {
  const root = copy();
  edit(root, 'nl/routes.json', () => ({ version: 1, slugs: { 'pag-over': 'wie-wij-zijn' } }));
  // the fixture's redirect goes to /over-ons/, which its own slug leaves
  edit(root, 'routes.json', (d) => ({ ...d, redirects: [] }));
  assert.deepEqual(await checked(root), []);
  const op = (body) => quietly(() => pagesOp(root, body));
  assert.equal(op({ op: 'home', id: 'pag-over' }).status, 200);
  assert.equal(slugOfPage(readContentDir(root), 'pag-over'), 'home', 'it shows "/" while home');
  assert.match(
    op({ op: 'add', slug: 'wie-wij-zijn', title: 'X' }).body.error,
    /\/wie-wij-zijn\/ is taken/,
  );
  assert.match(
    op({ op: 'slug', id: 'pag-alnl', slug: 'wie-wij-zijn' }).body.error,
    /\/wie-wij-zijn\/ is taken/,
  );
  assert.equal(op({ op: 'home', id: 'pag-home' }).status, 200);
  assert.ok(routesOf(root, 'nl').some((r) => r.path === '/wie-wij-zijn/' && r.pid === 'pag-over'));
  assert.deepEqual(await checked(root), []);
});

test('the page that is home from the start: its own slug is refused for add and rename; check passes once it moves there', async () => {
  const root = copy();
  edit(root, 'nl/routes.json', () => ({ version: 1, slugs: { 'pag-home': 'begin' } }));
  const op = (body) => quietly(() => pagesOp(root, body));
  assert.match(op({ op: 'add', slug: 'begin', title: 'Begin' }).body.error, /\/begin\/ is taken/);
  assert.match(op({ op: 'slug', id: 'pag-alnl', slug: 'begin' }).body.error, /\/begin\/ is taken/);
  assert.equal(op({ op: 'home', id: 'pag-over' }).body.oldHome, 'begin');
  assert.deepEqual(await checked(root), []);
});

test('duplicate and Set as home’s old-home slug skip the home page’s own slug', async () => {
  const root = copy();
  edit(root, 'nl/routes.json', () => ({ version: 1, slugs: { 'pag-home': 'over-ons-copy' } }));
  const op = (body) => quietly(() => pagesOp(root, body));
  assert.equal(op({ op: 'duplicate', id: 'pag-over' }).body.slug, 'over-ons-copy-2');
  assert.equal(op({ op: 'home', id: 'pag-alnl' }).status, 200);
  assert.deepEqual(await checked(root), []);
  // the old home page's shared slug: "old-home" is the home page's own slug, so the next one
  const other = copy();
  edit(other, 'nl/routes.json', () => ({ version: 1, slugs: { 'pag-home': 'old-home' } }));
  const res = quietly(() => pagesOp(other, { op: 'home', id: 'pag-over' }));
  assert.equal(res.body.oldHome, 'old-home');
  assert.ok(readJson(other, 'routes.json').routes['/old-home-2/'] === 'pag-home');
  assert.deepEqual(await checked(other), []);
});

// Every link that misses a translation goes to the default language (#164 comments 7771521925,
// 7771573815): pages, item pages, the form's thank-you page and the logo.

const pageFile = (id, widgets) => ({
  version: 1,
  kind: 'page',
  id,
  sections: [{ id: `sec-${id.slice(4)}`, widgets }],
});
const textLink = (id, page) => ({
  id,
  type: 'text',
  body: [{ style: 'paragraph', text: [{ t: 'Link', link: { page } }] }],
});
const form = (id, page) => ({
  id,
  type: 'form',
  config: { thankYouPage: { page } },
  fields: [{ name: 'email', type: 'email', label: 'Email', required: true }],
});

/** The two-language site with people (item pages in nl only) and links to what en misses. */
function probe() {
  const root = copy();
  edit(root, 'routes.json', (d) => ({
    ...d,
    routes: {
      ...d.routes,
      '/mensen/': 'pag-mens',
      '/mensen/[person]/': { page: 'pag-pers', source: 'people' },
      '/bedankt/': 'pag-thnk',
    },
  }));
  edit(root, 'header.json', (d) => ({
    ...d,
    header: [
      ...d.header,
      { id: 'mn-noor', item: { source: 'people', id: 'anna' } },
      { id: 'mn-peop', page: 'pag-mens', items: 'people' },
    ],
    cta: { show: true, page: 'pag-alnl' },
  }));
  for (const l of ['nl', 'en'])
    edit(root, `${l}/header.json`, (d) => ({
      ...d,
      labels: { ...d.labels, 'mn-noor': 'Anna', 'mn-peop': 'People' },
    }));
  const people = [{ id: 'noor', name: 'Noor' }];
  edit(root, 'nl/sources/people.json', () => ({
    version: 1,
    items: [...people, { id: 'anna', name: 'Anna' }],
  }));
  edit(root, 'en/sources/people.json', () => ({ version: 1, items: people }));
  edit(root, 'nl/pages/pag-mens.json', () => pageFile('pag-mens', []));
  edit(root, 'en/pages/pag-mens.json', () => pageFile('pag-mens', []));
  edit(root, 'nl/pages/pag-pers.json', () => ({
    version: 1,
    kind: 'page',
    id: 'pag-pers',
    ...paramPage('mensen/[person]', 'people'),
  }));
  edit(root, 'nl/pages/pag-thnk.json', () => pageFile('pag-thnk', []));
  edit(root, 'en/pages/pag-home.json', (d) => ({
    ...d,
    sections: [
      {
        ...d.sections[0],
        widgets: [
          ...d.sections[0].widgets,
          textLink('wdg-txt1', 'pag-alnl'),
          {
            id: 'wdg-btn2',
            type: 'button',
            label: 'Dutch',
            config: { link: { page: 'pag-alnl' } },
          },
          {
            id: 'wdg-list',
            type: 'list',
            source: { mode: 'all', from: 'people' },
            config: { template: 'preset:card', columns: '3' },
          },
          {
            id: 'wdg-btn3',
            type: 'button',
            label: 'Anna',
            config: { link: { item: { source: 'people', id: 'anna' } } },
          },
          form('wdg-frm1', 'pag-thnk'),
          form('wdg-frm2', 'pag-nope'),
        ],
      },
    ],
  }));
  edit(root, 'nl/footer.json', (d) => ({
    ...d,
    sections: [
      {
        ...d.sections[0],
        widgets: [
          ...d.sections[0].widgets,
          { id: 'wdg-fbtn', type: 'button', label: 'Over', config: { link: { page: 'pag-over' } } },
        ],
      },
    ],
  }));
  edit(root, 'en/footer.json', (d) => ({
    ...d,
    sections: [
      {
        ...d.sections[0],
        widgets: [
          ...d.sections[0].widgets,
          {
            id: 'wdg-fbtn',
            type: 'button',
            label: 'Dutch',
            config: { link: { page: 'pag-alnl' } },
          },
        ],
      },
    ],
  }));
  return root;
}
const rendered = (root, lang, id = 'home') =>
  warnings(() => {
    const content = loadContent(root, {}, lang);
    return renderRoute(
      buildRoutes(content).routes.find((r) => r.id === id),
      content,
    ).body;
  });

test('another language: every link to a page or item page it misses goes to the default-language URL, with no warning', () => {
  const root = probe();
  const [body, seen] = rendered(root, 'en');
  const links = (re) => [...body.matchAll(re)].map((m) => m[1]);
  // text link, button, footer button, CTA: the Dutch-only page
  assert.match(body, /<a href="\/alleen-nl\/"[^>]*>Link<\/a>|href="\/alleen-nl\/"[^>]*>Link</);
  assert.match(body, /<a class="btn glass" href="\/alleen-nl\/"[^>]*><span>Dutch<\/span>/);
  assert.match(body, /<footer[\s\S]*href="\/alleen-nl\/"[\s\S]*<\/footer>/);
  assert.match(body, /class="btn glass nav__cta" href="\/alleen-nl\/"/);
  // English has no [param] page for people: Noor's item page is the Dutch one
  assert.ok(links(/class="li__link[^"]*" href="([^"]+)"/g).includes('/mensen/noor/'), body);
  // Anna is not in the English source: the button and the menu item go to her Dutch page
  assert.match(body, /href="\/mensen\/anna\/"[^>]*><span>Anna<\/span>/);
  assert.match(body, /class="nav__item" href="\/mensen\/anna\/"/);
  // the dropdown of people lists the English items, at their Dutch pages
  assert.match(body, /class="dd-link" href="\/mensen\/noor\/"/);
  // the form's thank-you page missing in English: the Dutch one
  assert.match(body, /data-thank-you-page="\/bedankt\/"/);
  const missed = seen.filter((w) => /\[links\]|\[routes\]/.test(w) && !/pag-nope/.test(w));
  assert.deepEqual(missed, []);
  assert.ok(!body.includes('href="#"'), 'no link to nowhere');
});

test('a target missing in the default language too: "#" and the warning; a form stays and shows its message', () => {
  const root = probe();
  // its own missing page: a warning is said once per run (warnOnce)
  edit(root, 'en/pages/pag-home.json', (d) =>
    JSON.parse(JSON.stringify(d).replace('"pag-nope"', '"pag-zero"')),
  );
  const [body, seen] = rendered(root, 'en');
  // the form whose thank-you page is in no language: no data-thank-you-page, so it stays
  const second = body.slice(body.indexOf('id="contact-wdg-frm2"') - 300);
  assert.doesNotMatch(second.slice(0, second.indexOf('</form>')), /data-thank-you-page/);
  assert.match(seen.join('\n'), /\[links\].*config\.thankYouPage.*"pag-zero", which is no page/);
  // a menu item to an item in no language's source
  const other = probe();
  edit(other, 'header.json', (d) => ({
    ...d,
    header: [...d.header, { id: 'mn-gone', item: { source: 'people', id: 'nobody' } }],
  }));
  edit(other, 'en/header.json', (d) => ({ ...d, labels: { ...d.labels, 'mn-gone': 'Nobody' } }));
  const [b2, s2] = rendered(other, 'en');
  assert.match(b2, /class="nav__item" href="#"[^>]*><span>Nobody/);
  assert.match(s2.join('\n'), /\[links\].*item "nobody" of "people", which isn't there/);
});

test('the default language and a one-language site are unchanged: a link to a page only another language has stays "#"', () => {
  const root = probe();
  edit(root, 'nl/pages/pag-home.json', (d) => ({
    ...d,
    sections: [
      { ...d.sections[0], widgets: [...d.sections[0].widgets, textLink('wdg-txt9', 'pag-enly')] },
    ],
  }));
  const [body, seen] = rendered(root, 'nl');
  assert.match(body, /href="#"[^>]*>Link</);
  assert.match(seen.join('\n'), /\[links\].*points at page "pag-enly", which is no page/);
  assert.equal(loadContent(root).defaultPaths, undefined);
  assert.equal(loadContent(SITE_A).defaultPaths, undefined);
});

test('the logo: another language without a home page goes to the default-language home', () => {
  const root = copy();
  fs.rmSync(abs(root, 'en/pages/pag-home.json'));
  const [body] = rendered(root, 'en', 'over-ons');
  assert.match(body, /class="header__logo" href="\/"/);
  // with a home page: its own home; the default language: "/"
  assert.match(pageOf(TWO, 'en', 'over-ons').body, /class="header__logo" href="\/en\/"/);
  assert.match(pageOf(TWO, 'nl', 'over-ons').body, /class="header__logo" href="\/"/);
  // no home page in the default language either: as before, the language's own home
  const none = copy();
  fs.rmSync(abs(none, 'en/pages/pag-home.json'));
  fs.rmSync(abs(none, 'nl/pages/pag-home.json'));
  assert.match(rendered(none, 'en', 'over-ons')[0], /class="header__logo" href="\/en\/"/);
});

// The dropdown rows after the all-links rule (#164 comment 7772692762).

test('a dropdown row for an item only this language has: its spot on the list page, not "#"', () => {
  const root = probe();
  edit(root, 'en/sources/people.json', (d) => ({
    ...d,
    items: [...d.items, { id: 'only-en', name: 'Only En' }],
  }));
  const [body] = rendered(root, 'en');
  // the dropdown row and the phone menu link of Only En: its spot on the English people page
  assert.match(body, /<a class="dd-link" href="\/en\/mensen\/#only-en">/);
  assert.match(body, /<a href="\/en\/mensen\/#only-en">Only En<\/a>/);
  // an item the default language has: still its default-language page
  assert.match(body, /<a class="dd-link" href="\/mensen\/noor\/">/);
  assert.match(body, /<a href="\/mensen\/noor\/">Noor<\/a>/);
  // the default language: its own item pages, as before
  const [nl] = rendered(root, 'nl');
  assert.match(nl, /<a class="dd-link" href="\/mensen\/noor\/">/);
  assert.match(nl, /<a class="dd-link" href="\/mensen\/anna\/">/);
});

// Pairing and hreflang (#164 Part 2). Fixed pages with the same file name share `alternates`.

const paired = (root) => {
  const groups = ['nl', 'en'].map((lang) => ({
    lang,
    routes: quietly(() => buildRoutes(loadContent(root, {}, lang)).routes),
  }));
  attachAlternates(groups, 'nl');
  return groups;
};

const headOf = (root, lang, id) => {
  const route = paired(root)
    .find((g) => g.lang === lang)
    .routes.find((r) => r.id === id);
  return quietly(() => renderRoute(route, loadContent(root, {}, lang)).head);
};

test('hreflang: self, the translation and x-default; canonical stays the page’s own URL', () => {
  const nl = headOf(TWO, 'nl', 'over-ons');
  const en = headOf(TWO, 'en', 'over-ons');
  for (const head of [nl, en]) {
    assert.match(head, /<link rel="alternate" hreflang="nl" href="https:\/\/studiotwee\.nl\/over-ons\/" \/>/);
    assert.match(head, /<link rel="alternate" hreflang="en" href="https:\/\/studiotwee\.nl\/en\/over-ons\/" \/>/);
    assert.match(
      head,
      /<link rel="alternate" hreflang="x-default" href="https:\/\/studiotwee\.nl\/over-ons\/" \/>/,
    );
  }
  assert.match(en, /<link rel="canonical" href="https:\/\/studiotwee\.nl\/en\/over-ons\/" \/>/);
  assert.doesNotMatch(en, /<link rel="canonical" href="https:\/\/studiotwee\.nl\/over-ons\/" \/>/);
  assert.match(nl, /<link rel="canonical" href="https:\/\/studiotwee\.nl\/over-ons\/" \/>/);
});

test('hreflang follows a language’s own slug', () => {
  const root = copy();
  edit(root, 'en/routes.json', () => ({ version: 1, slugs: { 'pag-over': 'about-us' } }));
  const route = paired(root)
    .find((g) => g.lang === 'en')
    .routes.find((r) => r.pid === 'pag-over');
  const en = quietly(() => renderRoute(route, loadContent(root, {}, 'en')).head);
  assert.equal(route.path, '/en/about-us/');
  assert.match(en, /hreflang="en" href="https:\/\/studiotwee\.nl\/en\/about-us\/"/);
  assert.match(en, /rel="canonical" href="https:\/\/studiotwee\.nl\/en\/about-us\/"/);
  assert.match(en, /hreflang="x-default" href="https:\/\/studiotwee\.nl\/over-ons\/"/);
});

test('hreflang is left out for an untranslated page, a noindex page and a 404', () => {
  assert.doesNotMatch(headOf(TWO, 'nl', 'alleen-nl'), /rel="alternate"/);
  assert.doesNotMatch(headOf(TWO, 'en', 'only-english'), /rel="alternate"/);
  assert.doesNotMatch(headOf(TWO, 'nl', '404'), /rel="alternate"/);
  const root = copy();
  edit(root, 'en/pages/pag-over.json', (d) => ({ ...d, meta: { noindex: true } }));
  assert.doesNotMatch(headOf(root, 'en', 'over-ons'), /rel="alternate"/);
  // the indexable page still names both URLs
  const nl = headOf(root, 'nl', 'over-ons');
  assert.match(nl, /hreflang="en" href="https:\/\/studiotwee\.nl\/en\/over-ons\/"/);
  assert.match(nl, /hreflang="x-default"/);
});

test('item pages are not paired', () => {
  const groups = [
    { lang: 'nl', routes: [{ pid: 'pag-item', path: '/mensen/noor/', template: 'people' }] },
    { lang: 'en', routes: [{ pid: 'pag-item', path: '/en/people/noor/', template: 'people' }] },
  ];
  attachAlternates(groups, 'nl');
  assert.equal(groups[0].routes[0].alternates, undefined);
  assert.equal(groups[1].routes[0].alternates, undefined);
});

// ewcms check (#164 Part 3): every language folder, the warnings and problems the issue names.

const report = async (root) => {
  const warnings = [];
  const problems = await quietly(() => checkContentOf(root, { warnings }));
  return { problems, warnings };
};

test('ewcms check: a clean two-language site has no problems, and names what is not translated', async () => {
  const { problems, warnings } = await report(TWO);
  assert.deepEqual(problems, []);
  assert.deepEqual(
    warnings.filter((w) => !/overlap/.test(w)),
    [
      'content/nl: pages not translated: pag-enly',
      'content/en: pages not translated: pag-alnl',
      'content/nl: only in this folder: pages/pag-alnl.json',
      'content/en: only in this folder: pages/pag-enly.json',
    ],
  );
});

test('ewcms check: languages must be a list of codes, and lang one of them', async () => {
  const bad = copy();
  edit(bad, 'site.json', (d) => ({ ...d, languages: 'EN' }));
  assert.match(
    (await report(bad)).problems.join('\n'),
    /content\/site\.json: "languages" must be a list of language codes like "en" or "nl"/,
  );
  const caps = copy();
  edit(caps, 'site.json', (d) => ({ ...d, languages: ['EN'] }));
  assert.match(
    (await report(caps)).problems.join('\n'),
    /"languages" must be a list of language codes like "en" or "nl"/,
  );
  const missing = copy();
  edit(missing, 'site.json', (d) => ({ ...d, languages: ['en'] }));
  assert.match(
    (await report(missing)).problems.join('\n'),
    /content\/site\.json: "lang" must be one of "languages" \("nl" is not listed\)/,
  );
});

test('ewcms check: a listed language with no folder is a problem', async () => {
  const root = copy();
  edit(root, 'site.json', (d) => ({ ...d, languages: ['nl', 'en', 'de'] }));
  assert.match(
    (await report(root)).problems.join('\n'),
    /content\/de\/: listed language "de" has no folder/,
  );
});

test('ewcms check: text keys left in a shared file are a problem', async () => {
  const site = copy();
  edit(site, 'site.json', (d) => ({ ...d, name: 'Studio Twee' }));
  assert.match(
    (await report(site)).problems.join('\n'),
    /content\/site\.json: "name": text goes in each language's own site\.json \(content\/<lang>\/site\.json\)/,
  );
  const menu = copy();
  edit(menu, 'header.json', (d) => ({
    ...d,
    header: d.header.map((item, i) => (i === 0 ? { ...item, label: 'Home', all: 'Alles' } : item)),
    cta: { ...d.cta, label: 'Mail' },
  }));
  assert.match(
    (await report(menu)).problems.join('\n'),
    /content\/header\.json: "label", "all", "cta\.label": text goes in each language's own header\.json/,
  );
});

test('ewcms check: a menu id used twice, and a label for an id the menu has not', async () => {
  const root = copy();
  edit(root, 'header.json', (d) => ({ ...d, header: [...d.header, { ...d.header[0] }] }));
  assert.match(
    (await report(root)).problems.join('\n'),
    /content\/header\.json: header item 4: "mn-home" is used twice/,
  );
  const labels = copy();
  edit(labels, 'en/header.json', (d) => ({ ...d, labels: { ...d.labels, 'mn-nope': 'Nope' } }));
  assert.match(
    (await report(labels)).problems.join('\n'),
    /content\/en\/header\.json: labels "mn-nope" is not a menu item id/,
  );
});

test('ewcms check: a language folder needs footer.json, and its routes.json has slugs', async () => {
  const root = copy();
  fs.rmSync(abs(root, 'en/footer.json'));
  assert.match((await report(root)).problems.join('\n'), /content\/en\/footer\.json is missing/);
  const routes = copy();
  edit(routes, 'en/routes.json', () => ({ version: 1, routes: {}, redirects: [] }));
  assert.match(
    (await report(routes)).problems.join('\n'),
    /content\/en\/routes\.json: a language's routes\.json has "slugs", not "routes" or "redirects"/,
  );
});

test('ewcms check: footer ids, a page with no route, and a link missing /<lang>/', async () => {
  const foot = copy();
  edit(foot, 'en/footer.json', (d) => {
    d.sections[0].widgets[0].id = 'wdg-other';
    return d;
  });
  assert.match(
    (await report(foot)).warnings.join('\n'),
    /content\/en: footer section and widget ids differ from the default language/,
  );
  const lost = copy();
  edit(lost, 'en/pages/pag-noroute.json', () => ({
    version: 1,
    kind: 'page',
    id: 'pag-noroute',
    sections: [],
  }));
  const lostReport = await report(lost);
  assert.deepEqual(lostReport.problems, []);
  assert.match(lostReport.warnings.join('\n'), /content\/en: page files with no route: pag-noroute/);
  assert.match(
    lostReport.warnings.join('\n'),
    /content\/en: only in this folder: pages\/pag-enly\.json, pages\/pag-noroute\.json/,
  );
  const hrefs = copy();
  edit(hrefs, 'en/footer.json', (d) => {
    d.sections[0].widgets[0].body[0].text.push(
      { t: 'bare', link: { href: '/over-ons/' } },
      { t: 'root', link: { href: '/' } },
      { t: 'ok', link: { href: '/en/over-ons/' } },
      { t: 'mail', link: { href: 'mailto:hallo@studiotwee.nl' } },
      { t: 'photo', link: { href: '/media/a.jpg' } },
    );
    return d;
  });
  const line = (await report(hrefs)).warnings.find((w) => /internal links/.test(w));
  assert.equal(
    line,
    'content/en: internal links without the /en/ prefix: "/over-ons/" in footer.json, "/" in footer.json',
  );
});
