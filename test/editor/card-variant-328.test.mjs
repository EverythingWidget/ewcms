import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from '../../src/editor/store.js';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';

after(cleanup);

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const CALLERS = [
  'src/editor/svelte/widgets/WidgetCard.svelte',
  'src/editor/svelte/content/PageCard.svelte',
  'src/editor/svelte/sections/SectionCard.svelte',
  'src/editor/svelte/controls/Collapsible.svelte',
  'src/editor/svelte/site-settings/CustomCodeSlots.svelte',
];

function stubWindow() {
  Object.assign(globalThis, {
    innerWidth: 1280,
    innerHeight: 844,
    matchMedia: () => ({ matches: true }),
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    CSS: { escape: (s) => s },
  });
}

function fresh() {
  const target = document.createElement('div');
  document.body.append(target);
  return target;
}

test('Card applies variant and tone classes for widget, page, section, and collapsible looks', async () => {
  const { Component, mount, flushSync } = await load('controls/Card.svelte');
  const looks = [
    { variant: 'widget', tone: 'widget' },
    { variant: 'page', tone: 'page' },
    { variant: 'section' },
    { variant: 'collapsible' },
  ];
  for (const props of looks) {
    const target = fresh();
    mount(Component, { target, props: { title: 'Look', ...props } });
    flushSync();
    const card = target.querySelector('.card');
    assert.ok(card.classList.contains(`card--${props.variant}`), props.variant);
    if (props.tone) assert.ok(card.classList.contains(`card--tone-${props.tone}`), props.tone);
  }
});

test('widget, page, section, and collapsible callers use Card variant and tone without :global(.card) overrides', async () => {
  stubWindow();
  for (const rel of CALLERS) {
    const src = await readFile(resolve(repo, rel), 'utf8');
    assert.equal(src.includes(':global(.card'), false, rel);
    assert.equal(/:global\s*\{[^}]*\.(?:widget-card|page-card)\./s.test(src), false, rel);
  }

  const widget = await load('widgets/WidgetCard.svelte');
  const ul = document.createElement('ul');
  document.body.append(ul);
  widget.mount(widget.Component, {
    target: ul,
    props: {
      widget: { id: 'wdg-v1', type: 'text', text: 'Hello' },
      onopen() {},
      onselect() {},
    },
  });
  widget.flushSync();
  const widgetCard = ul.querySelector('[data-widget-card="wdg-v1"]');
  assert.ok(widgetCard.classList.contains('card--widget'));
  assert.ok(widgetCard.classList.contains('card--tone-widget'));

  const page = await load('content/PageCard.svelte');
  const pageTarget = fresh();
  page.mount(page.Component, { target: pageTarget, props: { title: 'About', path: '/about/' } });
  page.flushSync();
  const pageCard = pageTarget.querySelector('.card.page-card');
  assert.ok(pageCard.classList.contains('card--page'));
  assert.ok(pageCard.classList.contains('card--tone-page'));

  const file = 'pages/pag-var.json';
  const store = createStore();
  store.load({
    [file]: {
      version: 1,
      kind: 'page',
      id: 'pag-var',
      meta: { title: 'Var', description: 'x' },
      sections: [{ id: 'sec-v1', widgets: [] }],
    },
  });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const section = await load('sections/SectionCard.svelte');
  const sectionTarget = fresh();
  section.mount(section.Component, {
    target: sectionTarget,
    props: { live, file, at: 0, onselect() {}, onsection() {}, onopen() {} },
  });
  section.flushSync();
  const sectionCard = sectionTarget.querySelector('.card.section-card');
  assert.ok(sectionCard.classList.contains('card--section'));

  globalThis.matchMedia = () => ({ matches: true });
  const collapsible = await load('controls/Collapsible.svelte');
  const collapsibleTarget = fresh();
  const children = collapsible.createRawSnippet(() => ({ render: () => '<p>Body</p>' }));
  collapsible.mount(collapsible.Component, {
    target: collapsibleTarget,
    props: { title: 'CTA', children },
  });
  collapsible.flushSync();
  const collapsibleCard = collapsibleTarget.querySelector('.card.collapsible');
  assert.ok(collapsibleCard.classList.contains('card--collapsible'));
});

test('Card owns the widget, page, section, and collapsible box looks', async () => {
  const src = await readFile(resolve(repo, 'src/editor/svelte/controls/Card.svelte'), 'utf8');
  assert.match(src, /\.card--widget\b/);
  assert.match(src, /\.card--page\b/);
  assert.match(src, /\.card--section\b/);
  assert.match(src, /\.card--collapsible\b/);
  assert.match(src, /\.card--tone-widget\b/);
  assert.match(src, /\.card--tone-page\b/);
  assert.match(src, /--c-widget-card/);
  assert.match(src, /--c-page-card/);
});
