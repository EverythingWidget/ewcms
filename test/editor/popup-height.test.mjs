import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPopup } from '../../src/editor/lib/widget-popup.js';
import { createStore } from '../../src/editor/store.js';
import { load, loadModule, cleanup, document, window } from '../helpers/dom.mjs';

after(cleanup);
after(() => {
  for (const [k, d] of saved)
    if (d) Object.defineProperty(window.HTMLElement.prototype, k, d);
    else delete window.HTMLElement.prototype[k];
});

const HEAD = 40;
const NAV = 40;
const MAX = Math.min(600, 844 - 24);
let cardTop = 100;
let winH = 844;
const rect = (left, top, width, height) => ({
  left,
  top,
  width,
  height,
  right: left + width,
  bottom: top + height,
});

let panelHeights = {};
const saved = ['offsetHeight', 'scrollHeight'].map((k) => [
  k,
  Object.getOwnPropertyDescriptor(window.HTMLElement.prototype, k),
]);

async function boot() {
  const mod = await load('SettingsPopup.svelte');
  Object.assign(globalThis, {
    innerWidth: 1280,
    innerHeight: winH,
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  });
  globalThis.CSS = { escape: (s) => s };
  window.Element.prototype.getBoundingClientRect = function () {
    return rect(520, cardTop, 380, 300);
  };
  const proto = window.HTMLElement.prototype;
  const has = (el, c) => String(el.getAttribute?.('class') || '').split(/\s+/).includes(c);
  const navHeight = (pop) =>
    [...pop.children].some((c) => c.getAttribute?.('role') === 'tablist') ? NAV : 0;
  const bodyContentHeight = (body) => {
    const panels = [...body.querySelectorAll('[role="tabpanel"]')];
    if (panels.length) {
      return Math.max(
        0,
        ...panels.map((p) => panelHeights[p.getAttribute('data-tab')] ?? Number(p.getAttribute('data-h') || 0)),
      );
    }
    return Number(body.querySelector('[data-h]')?.getAttribute('data-h') || 0);
  };
  const cap = () => Math.min(600, globalThis.innerHeight - 24);
  Object.defineProperty(proto, 'offsetHeight', {
    configurable: true,
    get() {
      if (has(this, 'settings-popup__head')) return HEAD;
      if (this.getAttribute?.('role') === 'tablist' && has(this.parentElement, 'settings-popup')) return NAV;
      if (has(this, 'settings-popup')) {
        const set = parseFloat(this.style.height);
        if (set) return set;
        const body = this.querySelector('.settings-popup__body');
        return Math.min(cap(), HEAD + navHeight(this) + (body ? bodyContentHeight(body) : 0));
      }
      if (has(this, 'settings-popup__body')) {
        const pop = this.parentElement;
        return Math.max(0, pop.offsetHeight - HEAD - navHeight(pop));
      }
      return 0;
    },
  });
  Object.defineProperty(proto, 'scrollHeight', {
    configurable: true,
    get() {
      if (has(this, 'settings-popup__body')) return Math.max(this.offsetHeight, bodyContentHeight(this));
      return 0;
    },
  });
  return mod;
}

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};

async function openPopup(html, { navHtml = '', panels = false } = {}) {
  const { Component, mount, unmount, flushSync, createRawSnippet } = await boot();
  const card = document.createElement('div');
  card.className = 'card';
  document.body.append(card);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, {
    target,
    props: {
      tone: 'section',
      id: 'sec-1',
      title: 'Section 1',
      icon: 'grip-lines',
      bridge: { doc: { querySelector: () => null } },
      popup: createPopup(memory()),
      onclose: () => {},
      card: () => card,
      nav: navHtml ? createRawSnippet(() => ({ render: () => navHtml })) : undefined,
      panels,
      children: createRawSnippet(() => ({ render: () => html })),
    },
  });
  flushSync();
  const root = document.querySelector('.settings-popup');
  await new Promise((r) => setTimeout(r, 5));
  flushSync();
  return {
    root,
    flush: flushSync,
    height: () => root.offsetHeight,
    async done() {
      await unmount(app);
      card.remove();
      target.remove();
    },
  };
}

async function openTabbedForm(tabs) {
  await boot();
  const { Component: Form, mount, unmount, flushSync } = await load('fields/Form.svelte');
  const { createLive } = await loadModule('state/live.svelte.js');
  const store = createStore();
  store.load({
    'pages/pag-home.json': {
      version: 1,
      kind: 'page',
      id: 'pag-home',
      title: 'Home',
      show: true,
    },
  });
  const live = createLive(store);
  const card = document.createElement('div');
  card.className = 'card';
  document.body.append(card);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Form, {
    target,
    props: {
      schema: {
        id: 'sec-1',
        title: 'Section 1',
        surface: 'popup',
        element: 'sec-1',
        save: 'pages/pag-home.json#',
        tabs,
      },
      live,
      tone: 'section',
      icon: 'grip-lines',
      popup: createPopup(memory()),
      onclose: () => {},
      card: () => card,
    },
  });
  flushSync();
  await new Promise((r) => setTimeout(r, 5));
  flushSync();
  const root = document.querySelector('.settings-popup');
  return {
    root,
    flush: flushSync,
    height: () => root.offsetHeight,
    async done() {
      await unmount(app);
      card.remove();
      target.remove();
    },
  };
}

const THREE_TABS = [
  { id: 'layout', label: 'Layout', fields: [{ pointer: '/show', label: 'Show on desktop', type: 'boolean' }] },
  { id: 'style', label: 'Style', fields: [{ pointer: '/title', label: 'Title', type: 'text' }] },
  { id: 'divider', label: 'Divider', fields: [] },
];

test('clicking or editing a control inside SettingsPopup does not reset scrollTop or write inline height', async () => {
  panelHeights = { layout: 1500, style: 420, divider: 300 };
  const p = await openTabbedForm(THREE_TABS);
  const activePanel = p.root.querySelector('[role="tabpanel"]:not([aria-hidden="true"])');
  const heightWrites = [];
  const origSetProperty = p.root.style.setProperty.bind(p.root.style);
  p.root.style.setProperty = (prop, val, ...rest) => {
    if (prop === 'height') heightWrites.push(val);
    return origSetProperty(prop, val, ...rest);
  };
  let heightAssigns = 0;
  const origHeightDesc = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(p.root.style), 'height');
  Object.defineProperty(p.root.style, 'height', {
    configurable: true,
    get() {
      return origHeightDesc?.get ? origHeightDesc.get.call(this) : '';
    },
    set(v) {
      heightAssigns++;
      if (origHeightDesc?.set) origHeightDesc.set.call(this, v);
    },
  });

  activePanel.scrollTop = 240;
  const toggle = activePanel.querySelector('[role="switch"], input, button');
  assert.ok(toggle);
  toggle.dispatchEvent(new window.Event('click', { bubbles: true }));
  toggle.dispatchEvent(new window.Event('input', { bubbles: true }));
  toggle.dispatchEvent(new window.Event('change', { bubbles: true }));
  p.flush();
  await new Promise((r) => setTimeout(r, 5));

  assert.equal(activePanel.scrollTop, 240);
  assert.equal(heightAssigns, 0);
  assert.deepEqual(heightWrites, []);
  assert.equal(p.root.style.height, '');
  await p.done();

  panelHeights = {};
  const plain = await openPopup('<div data-h="1200"><button type="button">Act</button></div>');
  const body = plain.root.querySelector('.settings-popup__body');
  body.scrollTop = 180;
  body.querySelector('button').dispatchEvent(new window.Event('click', { bubbles: true }));
  plain.flush();
  assert.equal(body.scrollTop, 180);
  assert.equal(plain.root.style.height, '');
  await plain.done();
});

test('switching tabbed popup tabs keeps all panels stacked, updates inert, and keeps one height', async () => {
  panelHeights = { layout: 180, style: 420, divider: 300 };
  const p = await openTabbedForm(THREE_TABS);
  const first = p.height();
  assert.equal(first, HEAD + NAV + panelHeights.style);
  assert.equal(p.root.style.height, '');

  const panels = () => [...p.root.querySelectorAll('[role="tabpanel"]')];
  assert.equal(panels().length, 3);
  assert.deepEqual(
    panels().map((el) => [el.getAttribute('data-tab'), Boolean(el.inert), el.getAttribute('aria-hidden')]),
    [
      ['layout', false, null],
      ['style', true, 'true'],
      ['divider', true, 'true'],
    ],
  );

  for (const [name, id] of [
    ['Style', 'style'],
    ['Divider', 'divider'],
    ['Layout', 'layout'],
  ]) {
    [...p.root.querySelectorAll('[role="tab"]')].find((t) => t.textContent.trim() === name).click();
    p.flush();
    assert.equal(p.height(), first);
    assert.equal(p.root.querySelector('[role="tabpanel"]:not([aria-hidden="true"])').getAttribute('data-tab'), id);
    assert.equal(p.root.querySelectorAll('[role="tabpanel"][aria-hidden="true"]').length, 2);
  }
  await p.done();
});

test('popup height matches the tallest tab under 600px and caps at min(600px, innerHeight - 24)', async () => {
  panelHeights = { layout: 120, style: 200, divider: 160 };
  const short = await openTabbedForm(THREE_TABS);
  assert.ok(short.height() < MAX);
  assert.equal(short.height(), HEAD + NAV + panelHeights.style);
  await short.done();

  panelHeights = { layout: 180, style: 1500, divider: 300 };
  const tall = await openTabbedForm(THREE_TABS);
  assert.equal(tall.height(), MAX);
  await tall.done();

  panelHeights = {};
  const plain = await openPopup('<div data-h="150">short</div>');
  assert.ok(plain.height() < MAX);
  assert.equal(plain.height(), HEAD + 150);
  await plain.done();
});

test('on a short window the popup caps at innerHeight - 24 and stays inside the window', async () => {
  const savedInner = globalThis.innerHeight;
  cardTop = 268;
  try {
    panelHeights = { layout: 180, style: 420, divider: 300 };
    winH = 500;
    const p = await openTabbedForm(THREE_TABS);
    const top = parseFloat(p.root.style.top);
    const bottom = top + p.height();
    assert.equal(p.height(), 500 - 24);
    assert.ok(bottom <= 500, 'bottom ' + bottom + ' is inside the 500px window');
    await p.done();
  } finally {
    cardTop = 100;
    winH = 844;
    globalThis.innerHeight = savedInner;
  }
});
