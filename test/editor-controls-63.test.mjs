// #63: a delete confirm shows Cancel then Delete and opens with the focus on Cancel (a Pages
// row, a linked page's redirect question, the Sources and Media windows); one panel back arrow
// (BackHead's default icon-only Button); a window's closing button says Close; one Duplicate
// icon (copy); small uppercase headings come from the three heading mixins.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { getRoutes } from '../src/render/routes.js';
import { pageEntries } from '../src/editor/lib/page-entries.js';
import { routed } from './helpers/routed.mjs';
import { cleanup, document, load, loadModule } from './helpers/dom.mjs';

const labels = (box) =>
  [...box.querySelectorAll('button')].map((b) => b.textContent.trim()).filter(Boolean);
const focused = () => document.activeElement?.textContent.trim();

let mount;
let unmount;
let flushSync;
let PagesList;
let ui;
before(async () => {
  ({ Component: PagesList, mount, unmount, flushSync } = await load('content/PagesList.svelte'));
  ({ ui } = await loadModule('state/ui.svelte.js'));
  globalThis.CSS ??= { escape: (s) => String(s).replace(/["\\]/g, '\\$&') };
  globalThis.ResizeObserver ??= class {
    observe() {}
    disconnect() {}
  };
});
after(cleanup);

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
const files = () =>
  routed({
    'site.json': { version: 1, name: 'Site', title: 'Site', url: 'https://example.com' },
    'header.json': { version: 1, header: [{ label: 'About us', page: 'pag-abou' }] },
    home: page('pag-home', 'Home'),
    about: page('pag-abou', 'About'),
    contact: page('pag-cont', 'Contact'),
    404: page('pag-nf00', 'Not found'),
  });

function pagesList() {
  const f = files();
  const routesNow = getRoutes(contentOf(f));
  const live = {
    files: f,
    routes: routesNow,
    sources: [],
    content: contentOf(f),
    get: () => undefined,
    changed: () => false,
    current: (x) => f[x],
    routeOf: (p) => routesNow.find((r) => r.path === p),
    store: { dirtyFiles: () => [], lastStep: () => null },
  };
  ui.pages = pageEntries(f, live.routes);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(PagesList, { target, props: { live, actions: { pagesOp: async () => null } } });
  flushSync();
  return { target, done: () => (unmount(app), target.remove()) };
}
import { contentFromFiles as contentOf } from '../src/render/files.js';


for (const [title, sel] of [
  ['Contact', '.pages-list__ask:not(.pages-list__ask--page)'],
  ['About', '.pages-list__ask--page'],
]) {
  test(`Pages list: the ${title} delete confirm shows Cancel then Delete, focus on Cancel`, async () => {
    const list = pagesList();
    list.target.querySelector(`[aria-label="Delete ${title}"]`).click();
    await new Promise((r) => setTimeout(r, 0));
    flushSync();
    const ask = list.target.querySelector(sel);
    assert.ok(ask, 'the confirm is open');
    const btns = labels(ask.querySelector('.pages-list__ask-btns'));
    assert.deepEqual(btns, ['Cancel', 'Delete']);
    assert.equal(focused(), 'Cancel');
    list.done();
  });
}

