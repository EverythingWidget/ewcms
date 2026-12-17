// #173 Part 2: the open form path (ui.form) keeps the selected tab, the one session key formTab
// remembers it, and on reload an explicit form path in the address wins over the session.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule, window } from './helpers/dom.mjs';

after(cleanup);

Object.assign(globalThis, {
  innerWidth: 1024,
  innerHeight: 768,
  addEventListener: () => {},
  removeEventListener: () => {},
  ResizeObserver: class {
    observe() {}
    disconnect() {}
  },
});
globalThis.CSS ??= { escape: (v) => String(v).replace(/[^\w-]/g, (c) => '\\' + c) };
const dialogProto = Object.getPrototypeOf(document.createElement('dialog'));
Object.defineProperty(dialogProto, 'open', {
  configurable: true,
  get() {
    return this.hasAttribute('open');
  },
});
dialogProto.showModal = function () {
  this.setAttribute('open', '');
};
dialogProto.close = function () {
  if (!this.hasAttribute('open')) return;
  this.removeAttribute('open');
  this.dispatchEvent(new window.Event('close'));
};

const mem = () => {
  const m = new Map();
  return {
    m,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
};
let session = mem();
globalThis.sessionStorage = {
  getItem: (k) => session.getItem(k),
  setItem: (k, v) => session.setItem(k, v),
  removeItem: (k) => session.removeItem(k),
};

const FILE = 'pages/pag-home.json';

async function liveFor() {
  const { createStore } = await import('../src/editor/store.js');
  const store = createStore();
  store.load({ [FILE]: { version: 1, kind: 'page', id: 'pag-home', title: 'Home', sub: 'Sub' } });
  const { createLive } = await loadModule('state/live.svelte.js');
  return createLive(store);
}

const FIELDS = [
  { pointer: '/title', label: 'Title', type: 'text' },
  { pointer: '/sub', label: 'Subtitle', type: 'text' },
];

async function mountForm(schema) {
  const { Component, mount, unmount, flushSync } = await load('fields/Form.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, {
    target,
    props: { live: await liveFor(), bridge: {}, schema },
  });
  flushSync();
  return {
    target,
    flushSync,
    done: () => {
      unmount(app);
      flushSync();
      target.remove();
    },
  };
}

// the state module a loaded Form.svelte imports
const state = () => loadModule('state/ui.svelte.js');
const settled = async (f) => {
  f.flushSync();
  await new Promise((r) => setTimeout(r, 0));
  f.flushSync();
};

test('a form with two tabs puts its default tab in ui.form; switching updates ui.form and formTab; closing clears ui.form', async () => {
  session = mem();
  const { ui } = await state();
  const f = await mountForm({
    id: 'wdg-ab7l',
    title: 'Text',
    save: FILE,
    surface: 'inline',
    tabs: [
      { id: 'content', label: 'Content', fields: [FIELDS[0]] },
      { id: 'layout', label: 'Layout', fields: [FIELDS[1]] },
    ],
  });
  await settled(f);
  assert.equal(ui.form, 'wdg-ab7l/content');
  assert.equal(session.getItem('formTab'), 'wdg-ab7l/content');

  const tabs = [...f.target.querySelectorAll('[role="tab"]')];
  tabs[1].dispatchEvent(new window.Event('click', { bubbles: true }));
  await settled(f);
  assert.equal(ui.form, 'wdg-ab7l/layout');
  assert.equal(session.getItem('formTab'), 'wdg-ab7l/layout');

  f.done();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(ui.form, '');
});

test('a form with one tab puts its bare id in ui.form, with no tab segment', async () => {
  session = mem();
  const { ui } = await state();
  const f = await mountForm({
    id: 'pag-lyos',
    title: 'Page settings',
    save: FILE,
    surface: 'inline',
    tabs: [{ id: 'only', label: 'Only', fields: FIELDS }],
  });
  await settled(f);
  assert.equal(ui.form, 'pag-lyos');
  f.done();

  const plain = await mountForm({
    id: 'pag-lyos',
    title: 'Page settings',
    save: FILE,
    surface: 'inline',
    fields: FIELDS,
  });
  await settled(plain);
  assert.equal(ui.form, 'pag-lyos');
  plain.done();
});

// reload, as persist-url.test.mjs drives it
const routes = { '/x/': { pid: 'pag-xxxx' } };
const live = {
  files: {
    'pages/pag-xxxx.json': {
      sections: [{ id: 'sec-ud3l', widgets: [{ id: 'wdg-ab7l', type: 'text' }] }],
    },
  },
  current: () => null,
  routeOf: (path) => routes[path],
};
let handlers, url;
function browser(href) {
  url = new URL(href, 'http://localhost');
  handlers = {};
  Object.assign(globalThis, {
    location: {
      get href() {
        return url.href;
      },
      get search() {
        return url.search;
      },
      get pathname() {
        return url.pathname;
      },
      get hash() {
        return url.hash;
      },
    },
    history: { state: null, replaceState: (_s, _t, h) => (url = new URL(h, url)) },
    addEventListener: (type, fn) => (handlers[type] = fn),
    document: { querySelector: () => null },
    requestAnimationFrame: (fn) => fn(),
  });
}

test('a reload restores the form from the one session key formTab; an explicit form path wins over it', async () => {
  const { restoreUi, restorePlace } = await import('../src/editor/svelte/state/persist.js');
  // persist.js imports the source rune module (compiled by the test preload), its own instance
  const { ui, setForm } = await import('../src/editor/svelte/state/ui.svelte.js');
  const bridge = {
    path: () => '/x/',
    api: { scrollTop: () => {} },
    doc: { querySelector: () => null },
  };

  // the session survives the reload: write it after the browser's storage is in place
  browser('/x/?edit&at=page');
  setForm('wdg-ab7l/layout');
  ui.form = '';
  restoreUi(bridge, live);
  await restorePlace();
  assert.equal(ui.form, 'wdg-ab7l/layout');

  ui.form = '';
  browser('/x/?edit&at=page&form=sec-ud3l/style');
  restoreUi(bridge, live);
  await restorePlace();
  assert.equal(ui.form, 'sec-ud3l/style');

  browser('/x/?edit&at=page');
  setForm('');
  ui.form = 'stale';
  restoreUi(bridge, live);
  await restorePlace();
  assert.equal(ui.form, '');
});
