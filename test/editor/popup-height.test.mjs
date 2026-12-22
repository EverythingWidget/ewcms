import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPopup } from '../../src/editor/lib/widget-popup.js';
import { load, cleanup, document, window } from '../helpers/dom.mjs';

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
const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });

let tabHeights = {};
const saved = ['offsetHeight', 'scrollHeight'].map((k) => [k, Object.getOwnPropertyDescriptor(window.HTMLElement.prototype, k)]);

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
  const content = (body) => {
    const scope = body.parentElement || body;
    const open = scope.querySelector('[role="tab"][aria-selected="true"]');
    return open ? tabHeights[open.textContent.trim()] : Number(body.querySelector('[data-h]')?.getAttribute('data-h') || 0);
  };
  Object.defineProperty(proto, 'offsetHeight', {
    configurable: true,
    get() {
      if (has(this, 'settings-popup__head')) return HEAD;
      if (this.getAttribute?.('role') === 'tablist' && has(this.parentElement, 'settings-popup')) return NAV;
      if (has(this, 'settings-popup__body')) {
        const pop = this.parentElement;
        const set = parseFloat(pop.style.height);
        return set ? set - HEAD - navHeight(pop) : content(this);
      }
      if (has(this, 'settings-popup')) {
        const set = parseFloat(this.style.height);
        return set || HEAD + navHeight(this) + content(this.querySelector('.settings-popup__body'));
      }
      return 0;
    },
  });
  Object.defineProperty(proto, 'scrollHeight', {
    configurable: true,
    get() {
      if (has(this, 'settings-popup__body')) return Math.max(this.offsetHeight, content(this));
      return 0;
    },
  });
  return mod;
}

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};

async function open(html, { navHtml = '' } = {}) {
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
      children: createRawSnippet(() => ({ render: () => '<div>' + html + '</div>' })),
    },
  });
  flushSync();
  const root = document.querySelector('.settings-popup');
  if (html.includes('role="tablist"') || navHtml.includes('role="tablist"')) wireTabs(root, flushSync);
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

const tabsHtml = (names) =>
  '<div role="tablist">' +
  names.map((n, i) => '<button role="tab" aria-selected="' + (i === 0) + '">' + n + '</button>').join('') +
  '</div><div class="panel"></div>';

function wireTabs(root, flush) {
  for (const t of root.querySelectorAll('[role="tab"]'))
    t.addEventListener('click', () => {
      for (const o of root.querySelectorAll('[role="tab"]')) o.setAttribute('aria-selected', String(o === t));
      flush();
    });
}

test('switching section popup tabs does not change the popup height', async () => {
  tabHeights = { Layout: 180, Style: 420, Divider: 300 };
  const p = await open(tabsHtml(['Layout', 'Style', 'Divider']));
  const first = p.height();
  const seen = [first];
  for (const name of ['Style', 'Divider', 'Layout']) {
    [...p.root.querySelectorAll('[role="tab"]')].find((t) => t.textContent.trim() === name).click();
    p.flush();
    await new Promise((r) => setTimeout(r, 5));
    seen.push(p.height());
  }
  assert.equal(p.root.querySelector('[role="tab"][aria-selected="true"]').textContent.trim(), 'Layout');
  assert.ok(seen.every((h) => h === first), 'one height on every tab: ' + seen.join(', '));
  assert.equal(first, HEAD + tabHeights.Style, 'as tall as the tallest tab');
  await p.done();
});

test("a popup whose tallest tab is shorter than the maximum is only as tall as that content", async () => {
  tabHeights = { Layout: 120, Style: 200, Divider: 160 };
  const p = await open(tabsHtml(['Layout', 'Style', 'Divider']));
  assert.ok(p.height() < MAX, 'not forced to the maximum');
  assert.equal(p.height(), HEAD + tabHeights.Style);
  await p.done();

  tabHeights = {};
  const plain = await open('<div data-h="150">short</div>');
  assert.ok(plain.height() < MAX, 'a popup without tabs is not forced to the maximum');
  assert.equal(plain.height(), HEAD + 150);
  await plain.done();
});

test('a tab taller than the maximum stops at the maximum height', async () => {
  tabHeights = { Layout: 180, Style: 1500, Divider: 300 };
  const p = await open(tabsHtml(['Layout', 'Style', 'Divider']));
  assert.equal(p.height(), MAX);
  await p.done();
});

test('on a short window the popup bottom stays inside the window after it opens', async () => {
  const savedInner = globalThis.innerHeight;
  cardTop = 268;
  try {
    tabHeights = { Layout: 180, Style: 420, Divider: 300 };
    winH = 500;
    const p = await open(tabsHtml(['Layout', 'Style', 'Divider']));
    const top = parseFloat(p.root.style.top);
    const bottom = top + p.height();
    assert.ok(p.height() > HEAD + tabHeights.Layout, 'the popup grew to the tallest tab');
    assert.ok(bottom <= 500, 'bottom ' + bottom + ' is inside the 500px window');
    await p.done();
  } finally {
    cardTop = 100;
    winH = 844;
    globalThis.innerHeight = savedInner;
  }
});

test('measureTabs measures all tabs when tablist lives in the nav slot outside body', async () => {
  tabHeights = { Layout: 180, Style: 420, Divider: 300 };
  const navHtml =
    '<div role="tablist">' +
    ['Layout', 'Style', 'Divider']
      .map((n, i) => '<button role="tab" aria-selected="' + (i === 0) + '">' + n + '</button>')
      .join('') +
    '</div>';
  const p = await open('<div class="panel"></div>', { navHtml });
  assert.equal(p.root.querySelector('.settings-popup__body [role="tab"]'), null);
  assert.equal(p.height(), HEAD + NAV + tabHeights.Style);
  assert.equal(p.root.querySelector('[role="tab"][aria-selected="true"]').textContent.trim(), 'Layout');
  await p.done();
});
