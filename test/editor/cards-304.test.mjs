import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../src/editor/store.js';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';

after(cleanup);

const WRAPPERS = '.card__body, .card__clip, .card__inner, .card__foot';
const text = (id, t) => ({ id, type: 'text', body: [{ style: 'paragraph', text: [{ t }] }] });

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

async function sectionCard() {
  stubWindow();
  const file = 'pages/pag-cards.json';
  const store = createStore();
  store.load({
    [file]: {
      version: 1,
      kind: 'page',
      id: 'pag-cards',
      meta: { title: 'Cards', description: 'x' },
      sections: [{ id: 'sec-c1', widgets: [text('wdg-c1', 'One'), text('wdg-c2', 'Two')] }],
    },
  });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const { Component, mount, flushSync } = await load('sections/SectionCard.svelte');
  const target = fresh();
  mount(Component, {
    target,
    props: { live, file, at: 0, onselect() {}, onsection() {}, onopen() {} },
  });
  flushSync();
  return target.querySelector('.card[data-section="sec-c1"]');
}

test('a section card is a section-card whose widget list sits directly inside it, with no wrappers', async () => {
  const card = await sectionCard();
  assert.ok(card.classList.contains('section-card'));
  const list = card.querySelector('ul');
  assert.equal(list.parentElement, card);
  assert.equal(card.querySelector(WRAPPERS), null);
});

test('a widget card is one li, the card itself, with no inner card or head', async () => {
  const card = await sectionCard();
  const widget = card.querySelector('[data-widget-card="wdg-c1"]');
  assert.equal(widget.tagName, 'LI');
  assert.ok(widget.classList.contains('widget-card'));
  assert.equal(widget.querySelector('.widget-card__card, .widget-card__head, li'), null);
  assert.ok(widget.querySelector('.widget-card__open'));
});

test('a section card with only its top bar has no empty body elements', async () => {
  const { Component, mount, flushSync } = await load('controls/Card.svelte');
  const target = fresh();
  mount(Component, { target, props: { title: 'Synced · Footer', off: true, onselect() {} } });
  flushSync();
  const card = target.querySelector('.card');
  assert.equal(card.children.length, 1);
  assert.ok(card.firstElementChild.classList.contains('card__bar'));
});

test('a widget card shows its body inside itself', async () => {
  stubWindow();
  const { Component, mount, flushSync, createRawSnippet } = await load('widgets/WidgetCard.svelte');
  const target = fresh();
  const ul = document.createElement('ul');
  target.append(ul);
  const body = createRawSnippet(() => ({
    render: () => '<div class="anim-settings">Settings</div>',
  }));
  mount(Component, {
    target: ul,
    props: {
      widget: text('wdg-b1', 'B'),
      onopen() {},
      onselect() {},
      open: true,
      motion: { animation: 'fade' },
      body,
    },
  });
  flushSync();
  const settings = ul.querySelector('.anim-settings');
  assert.equal(settings.closest('li').dataset.widgetCard, 'wdg-b1');
});

test('a collapsible card opens and closes, its content hidden while closed', async () => {
  globalThis.matchMedia = () => ({ matches: true });
  const { Component, mount, flushSync, createRawSnippet } = await load(
    'controls/Collapsible.svelte',
  );
  const target = fresh();
  const children = createRawSnippet(() => ({ render: () => '<p class="in">Body</p>' }));
  mount(Component, { target, props: { title: 'CTA', open: false, children } });
  flushSync();
  const head = target.querySelector('.card__head');
  const content = target.querySelector('.in');
  const hidden = () => content.closest('.collapsible__body').inert === true;
  assert.equal(head.getAttribute('aria-controls'), target.querySelector('.collapsible__body').id);
  assert.equal(hidden(), true);
  head.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
  flushSync();
  assert.equal(head.getAttribute('aria-expanded'), 'true');
  assert.equal(hidden(), false);
});

test('a list item card asked to be a list item is itself the li', async () => {
  const { Component, mount, flushSync } = await load('controls/ListItemCard.svelte');
  const ul = document.createElement('ul');
  document.body.append(ul);
  mount(Component, {
    target: ul,
    props: { as: 'li', item: { 'data-slot': 'head' }, name: 'Head', go: true },
  });
  flushSync();
  const li = ul.firstElementChild;
  assert.equal(li.tagName, 'LI');
  assert.ok(li.classList.contains('list-item-card'));
  assert.equal(li.dataset.slot, 'head');
  assert.equal(li.querySelector('li'), null);
});
