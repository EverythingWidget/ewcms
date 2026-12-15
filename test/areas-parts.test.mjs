// Header and Footer are areas of their own: in the areas list, each opens its part's panel; Pages
// holds only pages. The real AreaList and PagesList mounted (linkedom).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { EDIT_PANELS, areaOf, menuOf, opensIn, panelForTarget, partOf } from '../src/editor/areas.js';
import { routed } from './helpers/routed.mjs';
import { cleanup, document, load, loadModule } from './helpers/dom.mjs';

let AreaList;
let PagesList;
let mount;
let unmount;
let flushSync;
let ui;

before(async () => {
  ({ Component: AreaList, mount, unmount, flushSync } = await load('AreaList.svelte'));
  ({ Component: PagesList } = await load('PagesList.svelte'));
  ({ ui } = await loadModule('ui.svelte.js'));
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
    { id: 'sec-aaaa', widgets: [{ id: 'wdg-aaaa', type: 'text', body: [{ style: 'title', text: [{ t: title }] }] }] },
  ],
});
const files = routed({
  'header.json': { version: 1, header: [] },
  home: page('pag-home', 'Home'),
  about: page('pag-abou', 'About'),
});
const live = {
  files,
  routes: [
    { path: '/', id: 'home', pid: 'pag-home' },
    { path: '/about/', id: 'about', pid: 'pag-abou' },
  ],
  sources: [],
  get: () => undefined,
  changed: () => false,
  current: () => undefined,
};

function show(Component, actions) {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target, props: { live, actions } });
  flushSync();
  return { target, app };
}

test('the areas list has Pages, Header and Footer, each a panel; the part areas are the edit panels', () => {
  const ids = menuOf('structure').map((a) => a.id);
  assert.deepEqual(ids.slice(0, 3), ['pages', 'header', 'footer']);
  for (const id of ['header', 'footer']) {
    assert.equal(opensIn(areaOf(id)), 'panel');
    assert.equal(partOf(id), id);
    assert.ok(EDIT_PANELS.includes(id));
    assert.equal(panelForTarget({ kind: 'part', id }), id);
  }
  assert.equal(partOf('pages'), null);
  assert.equal(panelForTarget({ kind: 'page', path: '/' }), 'pages');
});

test('clicking Header or Footer in the areas list opens that panel', () => {
  const opened = [];
  const { target, app } = show(AreaList, { setPanel: (p) => opened.push(p) });
  const card = (id) => target.querySelector(`[data-area="${id}"]`);
  assert.ok(card('header') && card('footer'));
  card('header').click();
  card('footer').click();
  assert.deepEqual(opened, ['header', 'footer']);
  unmount(app);
});

test("Pages' subtitle counts pages only", () => {
  const { target, app } = show(AreaList, { setPanel() {} });
  const sub = (id) => target.querySelector(`[data-area="${id}"]`).textContent;
  assert.match(sub('pages'), /2 pages/);
  assert.doesNotMatch(sub('pages'), /[Ss]ite parts/);
  assert.match(sub('header'), /menu, logo and button/);
  unmount(app);
});

test('the Pages list holds pages only: no Header or Footer row', () => {
  ui.pages = live.routes.map((r) => ({ kind: 'page', pid: r.pid, title: r.id, path: r.path }));
  const { target, app } = show(PagesList, { setPanel() {}, pickTarget() {}, pagesOp: async () => null });
  const rows = [...target.querySelectorAll('[data-pages] .page-row')];
  assert.equal(rows.length, 2);
  assert.ok(!/Header|Footer/.test(target.querySelector('[data-pages]').textContent));
  assert.ok(![...target.querySelectorAll('h3, h4, .pages-list__head')].some((h) => /Site parts/.test(h.textContent)));
  unmount(app);
});
