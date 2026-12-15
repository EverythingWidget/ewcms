// A second language (#164 Part 1): site.json `languages`, content/<lang>/ folders, the other
// languages' URLs under /<lang>/, their overrides of the shared files, and the default language
// (site.json lang). Fixture: test/fixtures/two-languages (nl main, en other; pag-home and
// pag-over in both, pag-alnl only in nl, pag-enly only in en).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE_A } from './fixtures/index.mjs';
import { tempDir } from './helpers/temp-dir.mjs';
import { cleanup, document, load, window } from './helpers/dom.mjs';
import { loadContent, readContentDir } from '../src/cli/content.mjs';
import { contentDirOf, languagesOf } from '../src/cli/site-config.mjs';
import { buildRoutes, pathsOf, renderRoute, sitemapXml } from '../src/render/render.js';
import staticSite from '../src/cli/vite-plugin-static-site.mjs';

after(cleanup);

const TWO = fileURLToPath(new URL('./fixtures/two-languages', import.meta.url));
const copy = () => {
  const root = tempDir('two-languages-');
  fs.cpSync(TWO, root, { recursive: true });
  return root;
};
const edit = (root, file, fn) => {
  const abs = path.join(root, 'content', file);
  fs.writeFileSync(abs, JSON.stringify(fn(JSON.parse(fs.readFileSync(abs, 'utf8')))));
};
const routesOf = (root, lang) => buildRoutes(loadContent(root, {}, lang)).routes;
const pageOf = (root, lang, id) => {
  const content = loadContent(root, {}, lang);
  const route = buildRoutes(content).routes.find((r) => r.id === id);
  return renderRoute(route, content);
};

test('a one-language site: languages is [lang], the same files and no prefix', () => {
  assert.deepEqual(languagesOf(SITE_A), ['en']);
  assert.deepEqual(readContentDir(SITE_A, 'en'), readContentDir(SITE_A));
  assert.equal(loadContent(SITE_A).prefix, undefined);
  assert.ok(routesOf(SITE_A).every((r) => !r.path.startsWith('/en/')));
});

test('languages: the main language (lang) first, each with its folder', () => {
  assert.deepEqual(languagesOf(TWO), ['nl', 'en']);
  assert.equal(contentDirOf(TWO), path.join(TWO, 'content/nl'));
  assert.equal(contentDirOf(TWO, 'en'), path.join(TWO, 'content/en'));
});

test('routes: the main language at the root, the other under /en/, each with its lang', () => {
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

test('a page missing in en has no /en/ route and no warning; only the main language has a 404', () => {
  const { routes, warnings } = buildRoutes(loadContent(TWO, {}, 'en'));
  assert.ok(!routes.some((r) => r.pid === 'pag-alnl'));
  assert.ok(!routes.some((r) => r.out === '404.html'));
  assert.deepEqual(warnings, []);
});

test('an other language’s routes.json gives its own slugs: /en/about-us/, and links follow', () => {
  const root = copy();
  edit(root, 'en/routes.json', (d) => ({
    ...d,
    routes: { '/': 'pag-home', '/about-us/': 'pag-over', '/404/': 'pag-404n' },
  }));
  assert.ok(routesOf(root, 'en').some((r) => r.path === '/en/about-us/' && r.pid === 'pag-over'));
  assert.match(pageOf(root, 'en', 'home').body, /href="\/en\/about-us\/"/);
  assert.ok(routesOf(root, 'nl').some((r) => r.path === '/over-ons/'));
});

test('the English menu has the English labels; the CTA stays the shared one; the logo links to /en/', () => {
  const en = pageOf(TWO, 'en', 'home').body;
  assert.match(en, />About us</);
  assert.doesNotMatch(en, />Over ons</);
  assert.match(en, /href="mailto:hallo@studiotwee\.nl"/);
  assert.match(en, /class="header__logo" href="\/en\/"/);
  const nl = pageOf(TWO, 'nl', 'home').body;
  assert.match(nl, />Over ons</);
  assert.match(nl, /class="header__logo" href="\/"/);
});

test('a link to a page inside an English page points at /en/...', () => {
  const body = pageOf(TWO, 'en', 'home').body;
  assert.match(body, /href="\/en\/over-ons\/"/);
  assert.doesNotMatch(body, /href="\/over-ons\/"/);
});

test('<html lang>, the site texts and the built-in UI texts follow the language', () => {
  const en = loadContent(TWO, {}, 'en');
  assert.equal(en.site.lang, 'en');
  assert.equal(en.site.title, 'Studio Twee: design');
  assert.equal(en.site.name, 'Studio Twee');
  assert.equal(pageOf(TWO, 'en', 'home').lang, 'en');
  assert.equal(pageOf(TWO, 'nl', 'home').lang, 'nl');
  assert.match(pageOf(TWO, 'en', 'home').body, />Accept</);
  assert.match(pageOf(TWO, 'nl', 'home').body, />Accepteren</);
});

test('an override can’t change lang or the shared redirects', () => {
  const root = copy();
  edit(root, 'en/site.json', (d) => ({ ...d, lang: 'de', languages: ['de'] }));
  edit(root, 'en/routes.json', (d) => ({ ...d, redirects: [{ from: '/x/', to: '/en/' }] }));
  const en = loadContent(root, {}, 'en');
  assert.equal(en.site.lang, 'en');
  assert.deepEqual(en.site.languages, ['nl', 'en']);
  assert.deepEqual(en.redirects, [{ from: '/oud/', to: '/over-ons/' }]);
});

test('sitemap lists the nl and en URLs; the redirects know every language’s paths', () => {
  const contents = ['nl', 'en'].map((l) => loadContent(TWO, {}, l));
  const xml = sitemapXml(
    contents.flatMap((c) => buildRoutes(c).routes),
    contents[0].site.url,
  );
  for (const p of ['/', '/over-ons/', '/en/', '/en/over-ons/', '/en/only-english/'])
    assert.ok(xml.includes(`<loc>https://studiotwee.nl${p}</loc>`), p);
  const paths = pathsOf(contents[0], contents.slice(1));
  assert.ok(paths.has('/en/over-ons/') && paths.has('/over-ons/'));
});

test('default language: lang en puts the en pages at the root and the nl pages under /nl/', () => {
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
  assert.equal(loadContent(root, {}, 'en').site.title, 'Studio Twee: design');
  assert.equal(loadContent(root, {}, 'nl').site.title, 'Studio Twee: ontwerp');
  assert.match(pageOf(root, 'nl', 'home').body, /class="header__logo" href="\/nl\/"/);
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
  const two = await shown({
    version: 1,
    name: 'S',
    url: 'https://s.nl',
    lang: 'nl',
    languages: ['nl', 'en'],
  });
  assert.equal(two.label, 'Default language');
  assert.equal(two.options.length, 2);
  assert.match(two.options[0], /Nederlands/);
  assert.match(two.options[1], /English/);
  const one = await shown({ version: 1, name: 'S', url: 'https://s.nl', lang: 'nl' });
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
    await serve({ method: 'GET', url, headers: { accept: 'text/html' } }, res, (err) => {
      throw err || new Error(`${url}: not served`);
    });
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
