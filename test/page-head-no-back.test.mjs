// #178: a page open in edit mode has no back arrow in its header; Done is the way out.
// A template, a site part, a synced section and an area head keep their arrow. The real
// PageHead and AreaHead mounted (linkedom).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { routed } from './helpers/routed.mjs';
import { cleanup, document, load, loadModule } from './helpers/dom.mjs';

let PageHead;
let AreaHead;
let mount;
let unmount;
let flushSync;
let ui;

before(async () => {
  ({ Component: PageHead, mount, unmount, flushSync } = await load('PageHead.svelte'));
  ({ Component: AreaHead } = await load('AreaHead.svelte'));
  ({ ui } = await loadModule('ui.svelte.js'));
  globalThis.CSS ??= { escape: (s) => String(s).replace(/["\\]/g, '\\$&') };
  globalThis.ResizeObserver ??= class {
    observe() {}
    disconnect() {}
  };
});

after(cleanup);

const text = (t) => ({ id: 'wdg-aaaa', type: 'text', body: [{ style: 'title', text: [{ t }] }] });
const page = (id, title) => ({
  version: 1,
  kind: 'page',
  id,
  sections: [{ id: 'sec-aaaa', widgets: [text(title)] }],
});
const files = routed({
  home: page('pag-home', 'Home'),
  about: page('pag-abou', 'About'),
  'people/[person]': page('pag-pers', 'Person'),
  'site.json': { version: 1, name: 'Mock', title: 'Mock Studio', url: 'https://x.test' },
});
files['templates/tpl-card.json'] = {
  version: 1,
  kind: 'item-template',
  id: 'tpl-card',
  name: 'Card',
  sections: [{ id: 'sec-tpl', widgets: [] }],
};
files['synced/sy-band.json'] = {
  version: 1,
  kind: 'synced',
  id: 'sy-band',
  name: 'Closing band',
  sections: [{ id: 'sec-syn', widgets: [] }],
};
const routes = [
  { path: '/', id: 'home', pid: 'pag-home', title: 'Home' },
  { path: '/about/', id: 'about', pid: 'pag-abou', title: 'About' },
  { path: '/people/[person]/', id: 'people/[person]', pid: 'pag-pers', title: 'Person', template: true },
];
const live = {
  files,
  routes,
  routeOf: () => routes[2],
  sources: [],
  get: (file, ptr) =>
    ptr
      .split('/')
      .filter(Boolean)
      .reduce((o, k) => o?.[k], files[file]),
  changed: () => false,
  current: (file) => files[file],
  store: { set() {} },
};
const actions = { setPanel() {}, pickTarget() {}, pagesOp: async () => null };

const mountIn = (Component, props) => {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target, props });
  flushSync();
  return { target, app };
};
const headFor = (target) => {
  ui.originStack = [];
  ui.pages = [target];
  ui.target = { ...target };
  return mountIn(PageHead, { live, actions });
};
const buttons = (target) =>
  [...target.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'));
const backButtons = (target) => buttons(target).filter((l) => l && /^(Back|Done$)/.test(l));

test('a page open in edit mode: its header shows its name and gear, and no back button', () => {
  const { target, app } = headFor({ kind: 'page', pid: 'pag-abou', title: 'About', path: '/about/' });
  assert.match(target.textContent, /About/);
  assert.ok(target.querySelector('button[aria-label="Page settings"]'), 'the gear');
  assert.deepEqual(backButtons(target), []);
  unmount(app);
});

test('a [param] page open in edit mode has no back button either', () => {
  const { target, app } = headFor({
    kind: 'page',
    pid: 'pag-pers',
    title: 'Person',
    path: '/people/[person]/',
    template: true,
  });
  assert.match(target.textContent, /Person/);
  assert.ok(target.querySelector('button[aria-label="Page settings"]'), 'the gear');
  assert.deepEqual(backButtons(target), []);
  unmount(app);
});

test('a template page head still has its back button', () => {
  const { target, app } = headFor({
    kind: 'item-template',
    id: 'tpl-card',
    title: 'Card',
    path: '/__template/tpl-card/',
  });
  assert.equal(backButtons(target).length, 1);
  unmount(app);
});

test('a Header or Footer part head still has its back button', () => {
  for (const id of ['header', 'footer']) {
    const { target, app } = headFor({ kind: 'part', id, title: id });
    assert.ok(backButtons(target).includes('Back to areas'), id);
    unmount(app);
  }
});

test('a synced section head still has its back button', () => {
  const { target, app } = headFor({
    kind: 'synced',
    id: 'sy-band',
    title: 'Closing band',
    path: '/__synced/sy-band/',
    uses: [],
  });
  assert.equal(backButtons(target).length, 1);
  unmount(app);
});

test('an area head still has "Back to areas"', () => {
  for (const id of ['theme', 'pages']) {
    const { target, app } = mountIn(AreaHead, { id, actions });
    assert.ok(buttons(target).includes('Back to areas'), id);
    unmount(app);
  }
});

test('a page whose slug is the default language’s own: its header shows that URL, not the shared one', () => {
  const own = { ...files, 'lang/routes.json': { version: 1, slugs: { 'pag-abou': 'over-ons' } } };
  ui.originStack = [];
  ui.pages = [{ kind: 'page', pid: 'pag-abou', title: 'About', path: '/over-ons/' }];
  ui.target = { kind: 'page', pid: 'pag-abou', title: 'About', path: '/over-ons/' };
  const { target, app } = mountIn(PageHead, { live: { ...live, files: own }, actions });
  assert.equal(target.querySelector('.page-head__slug').textContent, '/over-ons/');
  unmount(app);
});
