import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../src/editor/store.js';
import { createSaveFlow } from '../../src/editor/save-flow.js';
import { createTargetNav } from '../../src/editor/target-nav.js';
import { createPreviewSync } from '../../src/editor/preview/preview-sync.js';
import { createLive } from '../../src/editor/svelte/state/live.svelte.js';
import {
  ui,
  setMode,
  selectWidgets,
  setForm,
  hooks,
} from '../../src/editor/svelte/state/ui.svelte.js';
import { toasts } from '../../src/editor/svelte/state/toasts.svelte.js';
import { TYPE_SPECIMEN } from '../../src/render/layout/type-specimen.js';
import { LANG_ROUTES, contentFromFiles, templateFile } from '../../src/render/content/files.js';
import { parseHTML } from 'linkedom';
import { getRoutes } from '../../src/render/content/routes.js';
import { routed } from '../helpers/routed.mjs';
import {
  fakeBridge,
  fakeData,
  fakeLive,
  fakeOverlay,
  fakePointer,
  fakeReady,
  memoryStorage,
} from '../helpers/editor-fakes.mjs';

globalThis.document = parseHTML('<html><body></body></html>').document;
globalThis.location = { href: 'http://test/', pathname: '/' };
globalThis.history = { replaceState() {} };

const page = (id, title) => ({
  version: 1,
  kind: 'page',
  id,
  title,
  sections: [{ id: 'sec-aaaa', widgets: [] }],
});
const HOME = { kind: 'page', pid: 'pag-home', path: '/', title: 'Home' };
const ABOUT = { kind: 'page', pid: 'pag-abou', path: '/about/', title: 'About' };
const PEOPLE = {
  kind: 'page',
  pid: 'pag-peop',
  path: '/people/[person]/',
  title: 'People',
  template: 'people/[person]',
  items: [{ path: '/people/anna/' }, { path: '/people/noor/' }],
};
const CARD = {
  kind: 'item-template',
  id: 'tpl-card',
  title: 'Card',
  path: '/__template/tpl-card/',
};
const BANNER = {
  kind: 'item-template',
  id: 'tpl-bann',
  title: 'Banner',
  path: '/__template/tpl-bann/',
};
const SYNCED = { kind: 'synced', id: 'sy-foot', title: 'Footer note', path: '/__synced/sy-foot/' };
const HEADER_PART = { kind: 'part', id: 'header', title: 'Header' };

function setup({ files = {}, api = {}, shown = '/', routes = null } = {}) {
  const store = createStore();
  store.load(files);
  const bridge = fakeBridge({ path: shown });
  const overlay = fakeOverlay();
  const live = fakeLive({
    routes: routes || [
      { pid: 'pag-home', path: '/' },
      { pid: 'pag-abou', path: '/about/' },
      { pid: 'pag-peop', path: '/people/anna/' },
      { pid: 'pag-new0', path: '/fresh/' },
    ],
  });
  const data = fakeData({ files });
  const saveFlow = createSaveFlow({
    store,
    bridge,
    data,
    storage: memoryStorage(),
    win: { addEventListener() {} },
    origin: 'http://test',
  });
  const nav = createTargetNav({
    store,
    live,
    bridge,
    overlay,
    saveFlow,
    startPath: () => '/',
    api,
  });
  return { store, bridge, overlay, live, data, nav };
}

beforeEach(() => {
  Object.assign(ui, {
    mode: 'browse',
    panel: 'areas',
    pageTab: null,
    path: '/',
    specimenFrom: '',
    originStack: [],
    popup: false,
    anim: null,
    pages: [HOME, ABOUT, PEOPLE, CARD, BANNER, SYNCED, HEADER_PART],
    target: HOME,
    previewAt: {},
  });
  selectWidgets([]);
  hooks.clicks = () => {};
  toasts.length = 0;
});

test('another panel than Pages browses; the Pages panel leaves the mode alone', () => {
  const { nav } = setup();
  ui.mode = 'edit';
  nav.setPanel('pages');
  assert.equal(ui.mode, 'edit');
  nav.setPanel('theme');
  assert.equal(ui.mode, 'browse');
  assert.equal(ui.panel, 'theme');
});

test('the Header panel opens the Header part for editing and shows it', () => {
  const { nav, bridge } = setup();
  nav.setPanel('header');
  assert.equal(ui.mode, 'edit');
  assert.deepEqual(ui.target, HEADER_PART);
  assert.deepEqual(bridge.called('navigate'), [], 'a part is not a page to navigate to');
});

test("a panel change tells the preview the clicks changed, and clears the preview's pick", () => {
  const { nav, bridge, overlay } = setup();
  ui.picked = { el: {}, kind: 'text' };
  nav.setPanel('theme');
  assert.equal(bridge.called('clicksChanged').length >= 1, true);
  assert.equal(ui.picked, null);
  assert.ok(overlay.calls.includes('refresh'));
});

test("back in browse nothing stays selected, nothing is open, and a part's lock returns to the page", () => {
  const { nav } = setup({ shown: '/about/' });
  ui.target = HEADER_PART;
  ui.originStack = [{ target: CARD }];
  ui.popup = true;
  selectWidgets(['wdg-1']);
  setMode('browse');
  nav.modeChanged();
  assert.deepEqual(ui.originStack, []);
  assert.equal(ui.popup, false);
  assert.equal(ui.widget, null);
  assert.deepEqual(ui.target, ABOUT, 'the page the preview shows');
});

test('Edit mode keeps the selection (only browse clears it)', () => {
  const { nav } = setup();
  ui.mode = 'edit';
  selectWidgets(['wdg-1']);
  nav.modeChanged();
  assert.equal(ui.widget, 'wdg-1');
});

test("the element's motion closes outside the Sections tab, and in browse", () => {
  const { nav } = setup();
  ui.mode = 'edit';
  ui.pageTab = 'sections';
  ui.anim = { id: 'a1' };
  nav.setPageTab('sections');
  assert.deepEqual(ui.anim, { id: 'a1' }, 'Sections in edit: it stays');
  nav.setPageTab('settings');
  assert.equal(ui.anim, null);
  ui.pageTab = 'sections';
  ui.anim = { id: 'a1' };
  ui.mode = 'browse';
  nav.applyClicks();
  assert.equal(ui.anim, null);
});

test('picking a page shows it, with its file set before the preview moves', () => {
  const { nav, bridge } = setup();
  const seen = [];
  bridge.navigate = (to) => seen.push({ to, target: { ...ui.target } });
  nav.pickTarget(ABOUT);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].to, '/about/');
  assert.equal(seen[0].target.file, 'pages/pag-abou.json');
  assert.equal(seen[0].target.pid, 'pag-abou');
});

test('a [param] page shows the item page the preview had, else the first; none: a message', () => {
  const { nav, bridge } = setup();
  ui.previewAt = { 'people/[person]': '/people/noor/' };
  nav.pickTarget(PEOPLE);
  assert.deepEqual(bridge.called('navigate').at(-1), ['navigate', '/people/noor/']);
  ui.previewAt = {};
  ui.path = '/elsewhere/';
  nav.pickTarget(PEOPLE);
  assert.deepEqual(bridge.called('navigate').at(-1), ['navigate', '/people/anna/']);
  nav.pickTarget({ ...PEOPLE, items: [] });
  assert.equal(bridge.called('navigate').length, 2);
  assert.match(toasts.at(-1).text, /has no pages to show/);
});

test('an item template or a synced section opens in the preview at its own address', () => {
  const { nav, bridge } = setup();
  nav.pickTarget(CARD);
  assert.deepEqual(ui.target, CARD);
  assert.deepEqual(bridge.called('navigate').at(-1), ['navigate', CARD.path]);
  nav.pickTarget(SYNCED);
  assert.deepEqual(bridge.called('navigate').at(-1), ['navigate', SYNCED.path]);
});

test('Edit template (from a List) opens it for editing; Back returns to the page it came from', () => {
  const { nav, bridge } = setup({ shown: '/about/' });
  ui.target = ABOUT;
  ui.path = '/about/';
  ui.openTemplate('tpl-card', { back: true });
  assert.equal(ui.mode, 'edit');
  assert.equal(ui.panel, 'pages');
  assert.deepEqual(ui.target, CARD);
  assert.equal(ui.originStack.length, 1);
  assert.equal(ui.originStack[0].target.pid, 'pag-abou');

  bridge.shownPath = CARD.path;
  assert.equal(nav.returnToOrigin(), true);
  assert.equal(ui.target.pid, 'pag-abou');
  assert.deepEqual(bridge.called('navigate').at(-1), ['navigate', '/about/']);
  assert.deepEqual(ui.originStack, []);
});

test('Back from a template reopens the widget it came from on the tab it showed, in the open form path (#174)', () => {
  globalThis.requestAnimationFrame ??= (f) => setTimeout(f, 0);
  const { nav, bridge } = setup({ shown: '/about/' });
  ui.target = ABOUT;
  ui.path = '/about/';
  selectWidgets(['wdg-list']);
  setForm('wdg-list/layout');
  ui.openTemplate('tpl-card', { back: true });
  setForm('wdg-card/content');

  bridge.shownPath = '/about/';
  assert.equal(nav.returnToOrigin(), true);
  assert.equal(ui.widget, 'wdg-list');
  assert.equal(ui.form, 'wdg-list/layout');
});

test('Back from a template opened inside a template returns to that template, under its name', () => {
  const { nav, store } = setup({
    files: { [templateFile('tpl-card')]: { version: 1, name: 'Album card (portrait)' } },
  });
  nav.pickTarget(CARD);
  ui.openTemplate('tpl-bann', { back: true });
  assert.deepEqual(ui.target, BANNER);
  assert.equal(ui.originStack.length, 1);
  assert.equal(ui.originStack[0].target.id, 'tpl-card');
  assert.equal(ui.originStack[0].title, 'Album card (portrait)', 'the template file name wins');
  assert.equal(store.current[templateFile('tpl-card')].name, 'Album card (portrait)');
  assert.equal(nav.returnToOrigin(), true);
  assert.deepEqual(ui.target, CARD);
});

test('opening a template without Back, or going to any other target, clears the way back', () => {
  const { nav } = setup();
  ui.openTemplate('tpl-card');
  assert.deepEqual(ui.originStack, []);
  ui.originStack = [{ target: HOME }];
  nav.pickTarget(ABOUT);
  assert.deepEqual(ui.originStack, []);
  ui.originStack = [{ target: HOME }];
  nav.setPanel('theme');
  assert.deepEqual(ui.originStack, []);
});

test('Back with nowhere to go does nothing; with a target that is gone, it clears the way', () => {
  const { nav } = setup();
  assert.equal(nav.returnToOrigin(), false);
  ui.originStack = [{ target: { kind: 'item-template', id: 'tpl-gone' }, path: '/' }];
  assert.equal(nav.returnToOrigin(), false);
  assert.deepEqual(ui.originStack, []);
});

test('a template or synced section that no longer exists says so', () => {
  setup();
  ui.openTemplate('tpl-nope');
  assert.equal(toasts.at(-1).text, 'That template no longer exists.');
  ui.openSynced('sy-nope');
  assert.equal(toasts.at(-1).text, 'That synced section no longer exists.');
});

test('a synced section opened from a page offers Back to the page; from elsewhere, none', () => {
  setup();
  ui.target = HOME;
  ui.openSynced('sy-foot');
  assert.deepEqual(ui.target, SYNCED);
  assert.equal(ui.originStack.length, 1);
  ui.target = CARD;
  ui.openSynced('sy-foot');
  assert.deepEqual(ui.originStack, []);
});

test('leaving the Theme panel closes the type specimen and returns to the page it replaced', () => {
  const { nav, bridge } = setup({ shown: TYPE_SPECIMEN });
  ui.specimenFrom = '/about/';
  nav.setPanel('areas');
  assert.deepEqual(bridge.called('navigate').at(-1), ['navigate', '/about/']);
  assert.equal(ui.specimenFrom, '');
});

test('showing the specimen remembers the page, and goes there', () => {
  const { nav, bridge } = setup({ shown: '/about/' });
  nav.showSpecimen(true);
  assert.equal(ui.specimenFrom, '/about/');
  assert.deepEqual(bridge.called('navigate').at(-1), ['navigate', TYPE_SPECIMEN]);
  bridge.shownPath = TYPE_SPECIMEN;
  nav.showSpecimen(true);
  assert.equal(bridge.called('navigate').length, 1, 'already shown: nothing');
  nav.showSpecimen(false);
  assert.deepEqual(bridge.called('navigate').at(-1), ['navigate', '/about/']);
});

test('the pages list follows the page the preview shows; a part stays a part', () => {
  const files = routed({
    'site.json': { name: 'Site' },
    home: page('pag-home', 'Home'),
    about: page('pag-abou', 'About'),
  });
  const { nav } = setup({
    files,
    shown: '/about/',
    routes: getRoutes(contentFromFiles(files)),
  });
  ui.target = { kind: 'page', pid: 'pag-abou', path: '/about/', file: 'pages/pag-abou.json' };
  nav.updatePages();
  assert.equal(ui.target.pid, 'pag-abou');
  ui.target = HEADER_PART;
  nav.updatePages();
  assert.deepEqual(ui.target, HEADER_PART);
});

test('a page with unsaved edits is not renamed, deleted or duplicated', async () => {
  const files = routed({ 'site.json': { name: 'Site' }, home: page('pag-home', 'Home') });
  let asked = 0;
  const { nav, store } = setup({
    files,
    api: { pagesOp: async () => asked++ },
  });
  store.set('pages/pag-home.json', '/title', 'Edited');
  for (const op of ['slug', 'delete', 'duplicate']) {
    assert.equal(await nav.pagesOp({ op, id: 'pag-home' }), null);
    assert.deepEqual(toasts.at(-1).files, ['pages/pag-home.json']);
  }
  assert.equal(asked, 0);
});

function slugSetup({ files, shown }) {
  const store = createStore();
  store.load(files);
  const live = createLive(store);
  const bridge = fakeBridge({ path: shown });
  const data = fakeData({ files });
  const api = {
    async pagesOp(body) {
      const next = { ...files };
      if (files[LANG_ROUTES]?.slugs?.[body.id]) {
        next[LANG_ROUTES] = {
          ...files[LANG_ROUTES],
          slugs: { ...files[LANG_ROUTES].slugs, [body.id]: body.slug },
        };
        data.load = async () => ({ files: next, from: 'test' });
        return {
          id: body.id,
          slug: body.slug,
          created: [],
          removed: [],
          changed: [LANG_ROUTES],
        };
      }
      const routes = { ...files['routes.json'].routes };
      const from = Object.keys(routes).find((p) => {
        const v = routes[p];
        return (typeof v === 'string' ? v : v?.page) === body.id;
      });
      delete routes[from];
      routes[`/${body.slug}/`] = body.id;
      next['routes.json'] = { ...files['routes.json'], routes };
      data.load = async () => ({ files: next, from: 'test' });
      return {
        id: body.id,
        slug: body.slug,
        created: [],
        removed: [],
        changed: ['routes.json'],
      };
    },
  };
  const saveFlow = createSaveFlow({
    store,
    bridge,
    data,
    storage: memoryStorage(),
    win: { addEventListener() {} },
    origin: 'http://test',
  });
  const overlay = fakeOverlay();
  const nav = createTargetNav({
    store,
    live,
    bridge,
    overlay,
    saveFlow,
    startPath: () => shown,
    api,
  });
  createPreviewSync({
    store,
    live,
    bridge,
    overlay,
    pointer: fakePointer(),
    ready: fakeReady(),
    nav,
    fonts: '',
    sendDraft: async () => {},
  });
  bridge.emit('navigate', shown);
  return { nav, bridge, store };
}

test('pagesOp slug on the shown page navigates the preview to the new path', async () => {
  const files = routed({
    'site.json': { name: 'Site' },
    home: page('pag-home', 'Home'),
    about: page('pag-abou', 'About'),
  });
  const shown = slugSetup({ files, shown: '/about/' });
  await shown.nav.pagesOp({ op: 'slug', id: 'pag-abou', slug: 'studio' });
  assert.deepEqual(shown.bridge.called('navigate').at(-1), ['navigate', '/studio/']);

  const bare = slugSetup({ files, shown: '/about' });
  await bare.nav.pagesOp({ op: 'slug', id: 'pag-abou', slug: 'studio' });
  assert.deepEqual(bare.bridge.called('navigate').at(-1), ['navigate', '/studio/']);
});

test('pagesOp slug on a shown own-slug page navigates the preview to the new path', async () => {
  const files = routed(
    {
      'site.json': { name: 'Site' },
      home: page('pag-home', 'Home'),
      about: page('pag-abou', 'About'),
    },
    { [LANG_ROUTES]: { version: 1, slugs: { 'pag-abou': 'over-mij' } } },
  );
  const shown = slugSetup({ files, shown: '/over-mij/' });
  await shown.nav.pagesOp({ op: 'slug', id: 'pag-abou', slug: 'over-mij-test' });
  assert.deepEqual(shown.bridge.called('navigate').at(-1), ['navigate', '/over-mij-test/']);

  const bare = slugSetup({ files, shown: '/over-mij' });
  await bare.nav.pagesOp({ op: 'slug', id: 'pag-abou', slug: 'over-mij-test' });
  assert.deepEqual(bare.bridge.called('navigate').at(-1), ['navigate', '/over-mij-test/']);
});

test('slug change of a page that is not shown does not navigate', async () => {
  const files = routed({
    'site.json': { name: 'Site' },
    home: page('pag-home', 'Home'),
    about: page('pag-abou', 'About'),
  });
  const { nav, bridge } = slugSetup({ files, shown: '/' });
  await nav.pagesOp({ op: 'slug', id: 'pag-abou', slug: 'studio' });
  assert.deepEqual(bridge.called('navigate'), []);
});

test('adding a page shows it; deleting the page shown goes home; deleting another leaves the preview', async () => {
  const files = routed({
    'site.json': { name: 'Site' },
    home: page('pag-home', 'Home'),
    about: page('pag-abou', 'About'),
  });
  const fresh = page('pag-new0', 'Fresh');
  const api = {
    async pagesOp(body) {
      if (body.op === 'add')
        return { id: 'pag-new0', created: ['pages/pag-new0.json'], removed: [], changed: [] };
      return { id: body.id, created: [], removed: [], changed: [] };
    },
  };
  const { nav, bridge, data } = setup({ files, api, shown: '/about/' });
  data.load = async () => ({ files: { ...files, 'pages/pag-new0.json': fresh }, from: 'test' });
  ui.path = '/about/';
  await nav.pagesOp({ op: 'add' });
  assert.deepEqual(bridge.called('navigate').at(-1), ['navigate', '/fresh/']);
  await nav.pagesOp({ op: 'delete', id: 'pag-home' });
  assert.equal(bridge.called('navigate').length, 1, 'another page: stays on About');
  await nav.pagesOp({ op: 'delete', id: 'pag-abou' });
  assert.deepEqual(bridge.called('navigate').at(-1), ['navigate', '/']);
});

test('a failed page operation says why and changes nothing', async () => {
  const { nav, bridge } = setup({
    api: {
      async pagesOp() {
        throw new Error('That address is taken');
      },
    },
  });
  assert.equal(await nav.pagesOp({ op: 'add' }), null);
  assert.equal(toasts.at(-1).text, 'That address is taken');
  assert.deepEqual(bridge.called('navigate'), []);
});

test('a new source: its files are loaded and its id returned; a failure says why', async () => {
  const ok = setup({ api: { sourcesOp: async () => ({ id: 'people', files: {} }) } });
  assert.equal(await ui.createSource('people'), 'people');
  void ok;
  setup({
    api: {
      async sourcesOp() {
        throw new Error('Name taken');
      },
    },
  });
  assert.equal(await ui.createSource('people'), null);
  assert.equal(toasts.at(-1).text, 'Name taken');
});

test('picking a page resolves once the preview shows it; a newer pick cancels it', async () => {
  const { bridge, nav } = setup();
  const settled = [];
  nav.pickTarget(ABOUT).then((ok) => settled.push(['about', ok]));
  bridge.emit('navigate', '/');
  await Promise.resolve();
  assert.deepEqual(settled, []);
  bridge.emit('navigate', '/about/');
  await Promise.resolve();
  assert.deepEqual(settled, [['about', true]]);
  nav.pickTarget(ABOUT).then((ok) => settled.push(['again', ok]));
  nav.pickTarget(HOME).then((ok) => settled.push(['home', ok]));
  bridge.emit('navigate', '/about/');
  await Promise.resolve();
  assert.deepEqual(settled.slice(1), [['again', false]]);
});
