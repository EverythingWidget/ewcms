// Ids inside, slugs outside: a page is its id ("pag-…") wherever the editor holds it (pages op,
// rows, selection, session, menu); its slug is only the visible URL. A delete's default
// redirect is the 404 page. The real pagesOp, PagesList and PageHead.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pagesOp } from '../src/editor/server/editor-server.mjs';
import { isRootFile } from '../src/render/files.js';
import { readContentDir, loadContent } from '../src/cli/content.mjs';
import { getRoutes } from '../src/render/routes.js';
import { pageEntries } from '../src/editor/lib/page-entries.js';
import { pageRows } from '../src/editor/lib/pages.js';
import { routed } from './helpers/routed.mjs';
import { tempDir } from './helpers/temp-dir.mjs';
import { pidAt } from './helpers/page-ids.mjs';
import { cleanup, document, load, loadModule } from './helpers/dom.mjs';

const page = (id, title) => ({
  version: 1,
  kind: 'page',
  id,
  sections: [
    {
      id: 'sec-aaaa',
      widgets: [{ id: 'wdg-aaaa', type: 'text', body: [{ style: 'title', text: [{ t: title }] }] }],
    },
  ],
});
const MENU = {
  version: 1,
  header: [
    { label: 'Home', page: 'pag-home' },
    { label: 'About us', page: 'pag-abou' },
  ],
};
const entries = (extra = {}) => ({
  'site.json': { version: 1, name: 'Site', title: 'Site', url: 'https://example.com' },
  'header.json': MENU,
  home: page('pag-home', 'Home'),
  about: page('pag-abou', 'About'),
  contact: page('pag-cont', 'Contact'),
  ...extra,
  404: page('pag-nf00', 'Not found'),
});
function site(extra) {
  const root = tempDir('pages-ids-');
  for (const [f, data] of Object.entries(routed(entries(extra)))) {
    const file = path.join(root, isRootFile(f) ? 'content' : 'content/en', f);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data));
  }
  return root;
}
const routes = (root) => JSON.parse(fs.readFileSync(path.join(root, 'content/routes.json'), 'utf8'));

test('a page op names the page by its id: a slug is not one', () => {
  const root = site();
  const bySlug = pagesOp(root, { op: 'slug', id: 'about', slug: 'studio' });
  assert.equal(bySlug.status, 404);
  assert.match(bySlug.body.error, /No page "about"/);
  const r = pagesOp(root, { op: 'slug', id: 'pag-abou', slug: 'studio' });
  assert.equal(r.status, 200, r.body.error);
  assert.deepEqual([r.body.id, r.body.slug], ['pag-abou', 'studio']);
});

test("renaming a slug keeps the page: same id and file, the menu's link, and it opens at the new slug", () => {
  const root = site();
  const r = pagesOp(root, { op: 'slug', id: 'pag-abou', slug: 'studio/about' });
  assert.equal(r.status, 200, r.body.error);
  assert.equal(routes(root).routes['/studio/about/'], 'pag-abou');
  assert.equal(pidAt(root, 'studio/about'), 'pag-abou');
  assert.ok(fs.existsSync(path.join(root, 'content/en/pages/pag-abou.json')), 'the same file');
  // the menu holds the id, so it still links the page, now at the new URL
  const menu = JSON.parse(fs.readFileSync(path.join(root, 'content/header.json'), 'utf8'));
  assert.deepEqual(menu.header[1], { label: 'About us', page: 'pag-abou' });
  const content = loadContent(root);
  const at = getRoutes(content).find((x) => x.pid === 'pag-abou');
  assert.equal(at.path, '/studio/about/');
  // the Pages list row and its entry are the same page under the same id
  const files = readContentDir(root);
  const row = pageRows(files).find((x) => x.id === 'pag-abou');
  assert.deepEqual([row.slug, row.path, row.linked], ['studio/about', '/studio/about/', true]);
  const entry = pageEntries(files, getRoutes(contentOf(files))).find((e) => e.pid === 'pag-abou');
  assert.equal(entry.path, '/studio/about/');
});

const { contentFromFiles: contentOf } = await import('../src/render/files.js');

test('order: a page goes before another by id', () => {
  const root = site();
  const r = pagesOp(root, { op: 'order', id: 'pag-cont', before: 'pag-abou' });
  assert.equal(r.status, 200, r.body.error);
  const order = Object.keys(routes(root).routes);
  assert.ok(order.indexOf('/contact/') < order.indexOf('/about/'), order.join());
  assert.equal(pagesOp(root, { op: 'order', id: 'pag-cont', before: 'about' }).status, 400);
});

test("a delete's default is the 404 page: no redirect, its URL is gone and its menu item goes", () => {
  const root = site();
  const r = pagesOp(root, { op: 'delete', id: 'pag-abou' });
  assert.equal(r.status, 200, r.body.error);
  assert.equal(routes(root).routes['/about/'], undefined);
  assert.deepEqual(routes(root).redirects ?? [], []);
  const menu = JSON.parse(fs.readFileSync(path.join(root, 'content/header.json'), 'utf8'));
  assert.deepEqual(
    menu.header.map((x) => x.page),
    ['pag-home'],
  );
  // a redirect is still there to ask for
  assert.equal(pagesOp(root, { op: 'delete', id: 'pag-cont', redirect: '/' }).status, 200);
  assert.equal(routes(root).redirects.find((x) => x.from === '/contact/')?.to, '/');
});

let PagesList;
let PageHead;
let mount;
let unmount;
let flushSync;
let ui;
before(async () => {
  ({ Component: PagesList, mount, unmount, flushSync } = await load('PagesList.svelte'));
  ({ Component: PageHead } = await load('PageHead.svelte'));
  ({ ui } = await loadModule('ui.svelte.js'));
  globalThis.CSS ??= { escape: (s) => String(s).replace(/["\\]/g, '\\$&') };
  globalThis.ResizeObserver ??= class {
    observe() {}
    disconnect() {}
  };
});
after(cleanup);

function liveOf(files) {
  const routesNow = getRoutes(contentOf(files));
  return {
    files,
    routes: routesNow,
    sources: [],
    content: contentOf(files),
    get: () => undefined,
    changed: () => false,
    current: (f) => files[f],
    routeOf: (p) => routesNow.find((r) => r.path === p),
    store: { dirtyFiles: () => [] },
  };
}
const mounted = (Component, props) => {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target, props });
  flushSync();
  return { target, done: () => (unmount(app), target.remove()) };
};

test('the delete dialog of a linked page defaults to the 404 page; the op names the page by id', () => {
  const files = routed(entries());
  const live = liveOf(files);
  ui.pages = pageEntries(files, live.routes);
  const ops = [];
  const list = mounted(PagesList, { live, actions: { pagesOp: async (b) => (ops.push(b), null) } });
  list.target.querySelector('[aria-label="Delete About"]').click();
  flushSync();
  const dialog = list.target.querySelector('.pages-list__ask--page');
  assert.ok(dialog, 'a linked page asks where its links go');
  assert.match(dialog.textContent, /404 page/);
  assert.match(dialog.textContent, /No redirect: its URL shows the 404 page/);
  [...dialog.querySelectorAll('.pages-list__ask-btns button')].find((b) => b.textContent.trim() === 'Delete').click();
  flushSync();
  assert.deepEqual(ops, [{ op: 'delete', id: 'pag-abou', redirect: null }]);
  list.done();
});

test("the page head follows the page by id when its slug changes", () => {
  const files = routed(entries());
  const live = liveOf(files);
  ui.pages = pageEntries(files, live.routes);
  ui.target = { ...ui.pages.find((e) => e.pid === 'pag-abou') };
  const head = mounted(PageHead, { live, actions: {} });
  assert.equal(head.target.querySelector('.page-head__slug').textContent, '/about/');
  head.done();
  // the same target (it holds the id), the slug now another: the head shows the new URL
  const rest = entries();
  delete rest.about;
  const renamed = routed({ ...rest, 'studio/about': page('pag-abou', 'About') });
  const live2 = liveOf(renamed);
  const again = mounted(PageHead, { live: live2, actions: {} });
  assert.equal(ui.target.pid, 'pag-abou');
  assert.equal(again.target.querySelector('.page-head__slug').textContent, '/studio/about/');
  again.done();
});
