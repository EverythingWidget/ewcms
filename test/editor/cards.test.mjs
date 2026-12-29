import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../src/editor/store.js';
import { routed } from '../helpers/routed.mjs';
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
  assert.ok(card.classList.contains('card'));
  assert.ok(card.classList.contains('section-card'));
  const list = card.querySelector('ul');
  assert.equal(list.parentElement, card);
  assert.equal(card.querySelector(WRAPPERS), null);
});

test('a widget card sits inside its li and is built by the shared Card', async () => {
  const card = await sectionCard();
  const widget = card.querySelector('[data-widget-card="wdg-c1"]');
  const li = widget.parentElement;
  assert.equal(li.tagName, 'LI');
  assert.equal(li.classList.contains('card'), false);
  assert.equal(widget.tagName, 'DIV');
  assert.ok(widget.classList.contains('card'));
  assert.ok(widget.classList.contains('widget-card'));
  assert.equal(widget.querySelector('.widget-row__card, .widget-row__head, li'), null);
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
  const widget = settings.closest('.card.widget-card');
  assert.equal(widget.dataset.widgetCard, 'wdg-b1');
  assert.equal(widget.parentElement.tagName, 'LI');
  assert.equal(widget.parentElement.classList.contains('card'), false);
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

test('page cards, template cards, header menu cards and area list cards sit inside li with class card', async () => {
  stubWindow();
  const store = createStore();
  store.load(
    routed({
      home: {
        version: 1,
        kind: 'page',
        id: 'pag-home',
        meta: { title: 'Home', description: 'x' },
        sections: [],
      },
      'templates/tpl-aaaa.json': {
        version: 1,
        kind: 'item-template',
        id: 'tpl-aaaa',
        meta: { title: 'Post' },
        sections: [],
      },
      'header.json': { menu: [{ id: 'mn-1', page: 'pag-home' }] },
      'en/header.json': { labels: { 'mn-1': 'Home' } },
      'site.json': { languages: ['en'] },
    }),
  );
  const { createLive } = await loadModule('state/live.svelte.js');
  const { ui } = await loadModule('state/ui.svelte.js');
  const prevPages = ui.pages;
  ui.pages = [{ kind: 'item-template', id: 'tpl-aaaa', title: 'Post', uses: [] }];
  const live = createLive(store);
  const actions = { setPanel() {}, openPage() {}, pagesOp: async () => ({}) };

  const pages = await load('content/PagesList.svelte');
  const pagesTarget = fresh();
  pages.mount(pages.Component, { target: pagesTarget, props: { live, actions, area: 'pages' } });
  pages.flushSync();
  const pageCards = [...pagesTarget.querySelectorAll('[data-pages] .card.page-card')];
  assert.ok(pageCards.length > 0);
  for (const c of pageCards) {
    assert.equal(c.parentElement.tagName, 'LI');
    assert.equal(c.parentElement.classList.contains('card'), false);
  }

  const tplTarget = fresh();
  pages.mount(pages.Component, { target: tplTarget, props: { live, actions, area: 'templates' } });
  pages.flushSync();
  const tplCards = [...tplTarget.querySelectorAll('[data-templates] .card.page-card')];
  assert.ok(tplCards.length > 0);
  for (const c of tplCards) {
    assert.equal(c.parentElement.tagName, 'LI');
    assert.equal(c.parentElement.classList.contains('card'), false);
  }

  const header = await load('content/HeaderPart.svelte');
  const headerTarget = fresh();
  header.mount(header.Component, { target: headerTarget, props: { live, actions, tab: 'menu' } });
  header.flushSync();
  const menuCards = [...headerTarget.querySelectorAll('.header-part__list .card.page-card')];
  assert.ok(menuCards.length > 0);
  for (const c of menuCards) {
    assert.equal(c.parentElement.tagName, 'LI');
    assert.equal(c.parentElement.classList.contains('card'), false);
  }

  const area = await load('shell/AreaList.svelte');
  const areaTarget = fresh();
  area.mount(area.Component, { target: areaTarget, props: { live, actions } });
  area.flushSync();
  const areaCards = [...areaTarget.querySelectorAll('ul .list-item')];
  assert.ok(areaCards.length > 0);
  for (const c of areaCards) {
    assert.equal(c.parentElement.tagName, 'LI');
    assert.equal(c.parentElement.classList.contains('card'), false);
  }

  const custom = await load('site-settings/CustomCode.svelte');
  const customTarget = fresh();
  custom.mount(custom.Component, { target: customTarget, props: { live, hint: 'Custom' } });
  custom.flushSync();
  const customCards = [...customTarget.querySelectorAll('.custom-code .list-item')];
  assert.ok(customCards.length > 0);
  for (const c of customCards) {
    assert.equal(c.parentElement.tagName, 'LI');
    assert.equal(c.parentElement.classList.contains('card'), false);
  }
  ui.pages = prevPages;
});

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

test('ListItem entries in dialogs and menus are list items, not cards', async () => {
  const { Component, mount, flushSync } = await load('controls/ListItem.svelte');
  const ul = document.createElement('ul');
  document.body.append(ul);
  mount(Component, {
    target: ul,
    props: { as: 'li', tone: 'dialog', name: 'People', meta: '3 items', go: true },
  });
  mount(Component, {
    target: ul,
    props: { tone: 'menu', name: 'Title', role: 'menuitem' },
  });
  flushSync();
  const dialogItem = ul.querySelector('li.list-item');
  assert.ok(dialogItem);
  assert.equal(dialogItem.classList.contains('card'), false);
  const menuItem = ul.querySelector('.list-item--menu');
  assert.ok(menuItem);
  assert.equal(menuItem.classList.contains('card'), false);
});
