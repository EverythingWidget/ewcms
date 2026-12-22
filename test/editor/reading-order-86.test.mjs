import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readingOrder, phoneStack } from '../../src/render/layout/grid.js';
import { createStore } from '../../src/editor/store.js';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';

after(cleanup);

const text = (id, t, base) => ({
  id,
  type: 'text',
  body: [{ style: 'paragraph', text: [{ t }] }],
  ...(base ? { layout: { base } } : {}),
});
const button = (id, label, base) => ({
  id,
  type: 'button',
  label,
  config: { link: { href: 'mailto:hello@example.com' } },
  layout: { base },
});

test('readingOrder: by desktop top (a follower from its leader), then left, then list order; the phone stack follows it', () => {
  const ws = [
    text('wdg-a', 'A', { col: 1, span: 40, row: 1 }),
    text('wdg-b', 'B', { col: 60, span: 40, row: 14 }),
    button('wdg-c', 'C', { col: 60, span: 20, row: 2 }),
    text('wdg-d', 'D', { link: { to: 'wdg-b', gap: 3 } }),
  ];
  assert.deepEqual(
    readingOrder(ws).map((w) => w.id),
    ['wdg-a', 'wdg-c', 'wdg-b', 'wdg-d'],
  );
  const stack = phoneStack(ws);
  assert.equal(stack.get('wdg-a').link, null);
  assert.equal(stack.get('wdg-c').link.to, 'wdg-a');
  assert.equal(stack.get('wdg-b').link.to, 'wdg-c');
  assert.equal(stack.get('wdg-d').link.to, 'wdg-b');
});

const ro404 = () => ({
  version: 1,
  kind: 'page',
  id: 'pag-078h',
  meta: { title: 'Not found', description: 'Page not found.' },
  sections: [
    {
      id: 'sec-ro01',
      widgets: [
        text('wdg-ro01', 'Portfolio', { col: 1, span: 50, row: 1 }),
        text('wdg-ro02', 'Recent work', { col: 60, span: 55, row: 14 }),
        button('wdg-ro03', 'See all work', { col: 60, span: 20, row: 2 }),
      ],
    },
    {
      id: 'sec-ro02',
      widgets: [
        text('wdg-ro05', 'Contact'),
        text('wdg-ro06', 'Write me.', { link: { to: 'wdg-ro05', gap: 2 } }),
        button('wdg-ro07', 'Email me', { link: { to: 'wdg-ro06', gap: 3 } }),
      ],
    },
    { id: 'sec-ro03', widgets: [text('wdg-ro08', 'Alone')] },
  ],
});

async function cards() {
  const file = 'pages/pag-078h.json';
  const store = createStore();
  store.load({ [file]: ro404() });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  Object.assign(globalThis, {
    innerWidth: 1280,
    innerHeight: 844,
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    CSS: { escape: (s) => s },
  });
  const { Component, mount, flushSync } = await load('sections/SectionCard.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  for (const at of [0, 1, 2])
    mount(Component, { target, props: { live, file, at, onselect() {}, onsection() {}, onopen() {} } });
  flushSync();
  const card = (id) => target.querySelector(`.card[data-section="${id}"]`);
  const widgetCard = (id) => target.querySelector(`[data-widget-card="${id}"]`);
  return { card, widgetCard, flushSync };
}

const NOTE = 'Shown above the';

test('section list: marks a widget shown above one listed before it, and only that one', async () => {
  const { widgetCard } = await cards();
  assert.match(widgetCard('wdg-ro03').textContent, /Shown above the Text on the page/);
  assert.equal(widgetCard('wdg-ro01').textContent.includes(NOTE), false);
  assert.equal(widgetCard('wdg-ro02').textContent.includes(NOTE), false);
  for (const id of ['wdg-ro05', 'wdg-ro06', 'wdg-ro07'])
    assert.equal(widgetCard(id).textContent.includes(NOTE), false, id);
});

test('the (i) about the reading order is on a section with two or more widgets, with its text', async () => {
  const { card, flushSync } = await cards();
  const info = (id) => card(id).querySelectorAll('[aria-label="About this section"]');
  assert.equal(info('sec-ro03').length, 0, 'none on a section with one widget');
  assert.equal(info('sec-ro02').length, 1);
  assert.equal(info('sec-ro01').length, 1);
  info('sec-ro01')[0].dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
  flushSync();
  const pop = card('sec-ro01').ownerDocument.querySelector('.popover');
  assert.match(
    pop.textContent.replace(/\s+/g, ' '),
    /Widgets are listed in reading order: the order screen readers and search engines read\. Where they show is set on the page\./,
  );
});

test('the list is named as the reading order, and the grip says what a drag changes', async () => {
  const { card, widgetCard } = await cards();
  assert.equal(
    card('sec-ro01').querySelector('ul').getAttribute('aria-label'),
    'Reading order of widgets of Section 1',
  );
  assert.equal(widgetCard('wdg-ro03').querySelector('[title^="Drag"]').getAttribute('title'), 'Drag to change reading order');
});
