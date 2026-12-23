import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile, preprocess } from 'svelte/compiler';
import * as sass from 'sass';
import { createStore } from '../../src/editor/store.js';
import { createPopup } from '../../src/editor/lib/widget-popup.js';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

after(cleanup);

function setupBrowserGlobals() {
  Object.assign(globalThis, {
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    CSS: { escape: (v) => String(v).replace(/[^\w-]/g, (c) => '\\' + c) },
    matchMedia: () => ({ matches: true }),
  });
}

function rect(left, top, width, height) {
  return { left, top, width, height, right: left + width, bottom: top + height };
}

test('PopupConnector attaches horizontally to the widget card edge, not the inner open button', async () => {
  setupBrowserGlobals();
  const { Component, mount, unmount, flushSync } = await load('controls/PopupConnector.svelte');

  const panel = document.createElement('div');
  panel.className = 'app__panel';
  panel.getBoundingClientRect = () => rect(490, 0, 310, 800);

  const card = document.createElement('div');
  card.className = 'card widget-card is-open';
  card.setAttribute('data-widget-card', 'wdg-1');
  card.getBoundingClientRect = () => rect(500, 200, 280, 60);

  const openBtn = document.createElement('button');
  openBtn.className = 'widget-card__open';
  openBtn.getBoundingClientRect = () => rect(528, 204, 244, 40);
  card.append(openBtn);
  panel.append(card);

  const pop = document.createElement('div');
  pop.className = 'settings-popup';
  pop.getBoundingClientRect = () => rect(100, 180, 380, 400);

  const head = document.createElement('div');
  head.className = 'settings-popup__head';
  head.getBoundingClientRect = () => rect(100, 180, 380, 44);
  pop.append(head);

  const target = document.createElement('div');
  document.body.append(panel, pop, target);

  const app = mount(Component, { target, props: { kind: 'widget', id: 'wdg-1' } });
  flushSync();
  await new Promise((r) => setTimeout(r, 20));
  flushSync();

  const path = document.querySelector('svg.popup-connector path');
  assert.ok(path, 'connector path is rendered');
  const d = path.getAttribute('d') || '';
  assert.ok(d.startsWith('M500 224 '), 'expected start at card left (500) and head mid-y (224), got ' + d);

  unmount(app);
  flushSync();
  panel.remove();
  pop.remove();
  target.remove();
});

test('open WidgetCard matches the compiled CSS rule for its accent ring', async () => {
  setupBrowserGlobals();
  const file = resolve(repo, 'src/editor/svelte/controls/Card.svelte');
  const src = await readFile(file, 'utf8');
  const pre = await preprocess(
    src,
    {
      style: ({ content, attributes, filename }) => {
        if (attributes.lang !== 'scss') return { code: content };
        const out = sass.compileString(content, { loadPaths: [dirname(filename)] });
        return { code: out.css };
      },
    },
    { filename: file },
  );
  const compiled = compile(pre.code, { filename: file, css: 'external' });
  const rules = [...compiled.css.code.matchAll(/([^{}]+)\{([^{}]+)\}/g)].map((m) => ({
    selector: m[1].trim(),
    body: m[2].trim(),
  }));
  const openRule = rules.find((r) => r.body.includes('var(--c-widget-accent)') && r.body.includes('box-shadow'));
  assert.ok(openRule, 'compiled CSS defines the open widget card accent box-shadow rule');

  const { Component, mount, unmount, flushSync } = await load('widgets/WidgetCard.svelte');
  const ul = document.createElement('ul');
  document.body.append(ul);

  const openApp = mount(Component, {
    target: ul,
    props: {
      widget: { id: 'wdg-open', type: 'text', text: 'Hello' },
      onopen() {},
      onselect() {},
      open: true,
    },
  });
  flushSync();
  const openCard = ul.querySelector('[data-widget-card="wdg-open"]');
  assert.ok(openCard);
  const openSelector = openRule.selector.replace(/\.svelte-[\w-]+/g, '');
  assert.equal(openCard.matches(openSelector), true);

  const closedApp = mount(Component, {
    target: ul,
    props: {
      widget: { id: 'wdg-closed', type: 'text', text: 'Hello' },
      onopen() {},
      onselect() {},
      open: false,
    },
  });
  flushSync();
  const closedCard = ul.querySelector('[data-widget-card="wdg-closed"]');
  assert.ok(closedCard);
  assert.equal(closedCard.matches(openSelector), false);

  unmount(openApp);
  unmount(closedApp);
  flushSync();
  ul.remove();
});

test('WidgetInspector renders Source only on the content tab via its schema slot and Form ignores flat lead', async () => {
  setupBrowserGlobals();
  const mem = () => {
    const m = new Map();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
  };
  globalThis.sessionStorage = mem();

  const file = 'pages/pag-home.json';
  const store = createStore();
  store.load({
    [file]: {
      version: 1,
      kind: 'page',
      id: 'pag-home',
      title: 'Home',
      sections: [
        {
          id: 'sec-1',
          widgets: [{ id: 'wdg-1', type: 'image', src: '', alt: '' }],
        },
      ],
    },
  });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);

  const { Component: WidgetInspector, mount, unmount, flushSync, createRawSnippet } = await load(
    'widgets/WidgetInspector.svelte',
  );
  const card = document.createElement('div');
  card.getBoundingClientRect = () => rect(520, 100, 280, 48);
  const target = document.createElement('div');
  document.body.append(card, target);

  const g = {
    id: 'wdg-1',
    type: 'image',
    title: 'Image',
    name: '',
    icon: 'image',
    file,
    widget: { at: 0, j: 0, section: 'sec-1' },
    fields: [{ ptr: '/sections/sec-1/widgets/wdg-1/src', propertyType: 'image' }],
  };

  const inspectorApp = mount(WidgetInspector, {
    target,
    props: {
      g,
      live,
      bridge: { doc: { querySelector: () => null } },
      sourceIds: ['posts'],
      onsource() {},
      onback() {},
      bare: true,
      popup: createPopup(mem()),
      card: () => card,
    },
  });
  flushSync();
  await new Promise((r) => setTimeout(r, 10));
  flushSync();

  const contentPanel = document.querySelector('[role="tabpanel"][data-tab="content"]');
  const layoutPanel = document.querySelector('[role="tabpanel"][data-tab="layout"]');
  assert.ok(contentPanel, 'content panel exists');
  assert.ok(layoutPanel, 'layout panel exists');
  assert.ok(contentPanel.textContent.includes('Source'), 'content tab renders Source');
  assert.equal(layoutPanel.textContent.includes('Source'), false, 'layout tab does not render Source');

  unmount(inspectorApp);
  flushSync();

  const { Component: Form } = await load('fields/Form.svelte');
  const lead = createRawSnippet(() => ({ render: () => '<div data-flat-lead>Leaked</div>' }));
  const formApp = mount(Form, {
    target,
    props: {
      schema: {
        id: 'test-form',
        title: 'Test',
        save: file,
        surface: 'inline',
        tabs: [
          { id: 'a', label: 'A', fields: [{ pointer: '/title', label: 'Title', type: 'text' }] },
          { id: 'b', label: 'B', fields: [{ pointer: '/title', label: 'Title', type: 'text' }] },
        ],
      },
      live,
      transient: true,
      lead,
    },
  });
  flushSync();
  assert.equal(target.querySelector('[data-flat-lead]'), null, 'Form ignores flat lead prop');

  unmount(formApp);
  flushSync();
  card.remove();
  target.remove();
});
