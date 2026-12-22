import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPopup, clampPos, EDGE, GAP, POP_W } from '../../src/editor/lib/widget-popup.js';
import { load, loadModule, cleanup, document, window } from '../helpers/dom.mjs';
import { createStore } from '../../src/editor/store.js';

after(cleanup);

const rect = (left, top, width, height) => ({
  left,
  top,
  width,
  height,
  x: left,
  y: top,
  right: left + width,
  bottom: top + height,
});
const BOX = {
  'app__panel': rect(900, 0, 380, 844),
  'widget-card': rect(912, 300, 356, 136),
  'widget-card__open': rect(912, 300, 356, 48),
  card: rect(912, 200, 356, 200),
  card__bar: rect(912, 200, 356, 48),
  'settings-popup': rect(520, 300, 380, 400),
  'settings-popup__head': rect(520, 300, 380, 48),
};
const ZERO = rect(0, 0, 0, 0);

async function boot() {
  const mod = await load('SettingsPopup.svelte');
  Object.assign(globalThis, {
    innerWidth: 1280,
    innerHeight: 844,
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  });
  globalThis.CSS = { escape: (s) => s };
  window.Element.prototype.getBoundingClientRect = function () {
    const c = String(this.getAttribute?.('class') || '').split(/\s+/);
    return BOX[c.find((x) => BOX[x])] ?? ZERO;
  };
  return mod;
}

const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};

async function open(tone, extra = {}) {
  const { Component, mount, unmount, flushSync, createRawSnippet } = await boot();
  const panel = document.createElement('div');
  panel.className = 'app__panel';
  const card = document.createElement('div');
  card.className = tone === 'widget' ? 'widget-card' : 'card';
  card.setAttribute(tone === 'widget' ? 'data-widget-card' : 'data-section', 'x-1');
  const head = document.createElement('div');
  head.className = tone === 'widget' ? 'widget-card__open' : 'card__bar';
  card.append(head);
  document.body.append(panel, card);
  const calls = { close: 0, focus: 0, located: [] };
  card.focus = () => calls.focus++;
  const popup = createPopup(memory());
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, {
    target,
    props: {
      tone,
      id: 'x-1',
      title: 'Section title',
      label: 'Intro',
      icon: tone === 'widget' ? 'star' : 'grip-lines',
      iconTitle: 'Intro',
      bridge: {
        doc: {
          querySelector(sel) {
            calls.located.push(sel);
            return null;
          },
        },
      },
      popup,
      onclose: () => calls.close++,
      card: () => card,
      children: createRawSnippet(() => ({ render: () => '<p class="inner">inside</p>' })),
      ...extra,
    },
  });
  flushSync();
  await new Promise((r) => setTimeout(r, 5));
  flushSync();
  const root = () => document.querySelector('.settings-popup');
  return {
    flush: flushSync,
    popup,
    calls,
    card,
    root,
    head: () => root().querySelector('.settings-popup__head'),
    async done() {
      await unmount(app);
      await new Promise((r) => setTimeout(r, 5));
      panel.remove();
      card.remove();
      target.remove();
    },
  };
}

function pointer(el, type, x, y) {
  const e = new window.Event(type, { bubbles: true, cancelable: true });
  Object.assign(e, { button: 0, clientX: x, clientY: y, pointerId: 1 });
  el.dispatchEvent(e);
}

test('tones: widget and section pop-ups are one dialog, named after what it edits, with its title and content', async () => {
  for (const tone of ['widget', 'section']) {
    const p = await open(tone);
    const r = p.root();
    assert.equal(document.querySelectorAll('.settings-popup').length, 1);
    assert.equal(r.getAttribute('role'), 'dialog');
    assert.equal(r.getAttribute('aria-label'), 'Intro settings');
    assert.equal(r.querySelector('.settings-popup__name').textContent, 'Section title');
    assert.ok(r.querySelector(`.settings-popup__icon.fa-${tone === 'widget' ? 'star' : 'grip-lines'}`));
    assert.equal(r.querySelector('.settings-popup__body .inner').textContent, 'inside', 'the content');
    await p.done();
    assert.equal(document.querySelector('.settings-popup'), null, 'gone with its owner');
  }
});

test('placement: 12px left of the panel, level with its card (widget-popup.js)', async () => {
  const p = await open('widget');
  const left = BOX['app__panel'].left - GAP - POP_W;
  assert.equal(p.root().style.left, `${left}px`);
  assert.equal(p.root().style.top, `${BOX['widget-card'].top}px`);
  await p.done();
});

test('drag by the header: moves with the pointer, kept inside the window, kept for the session', async () => {
  const p = await open('section');
  const head = p.head();
  head.setPointerCapture = () => {};
  const at = () => [parseInt(p.root().style.left), parseInt(p.root().style.top)];
  const [l0, t0] = at();
  pointer(head, 'pointerdown', l0 + 50, t0 + 20);
  p.flush();
  pointer(head, 'pointermove', l0 + 50 - 100, t0 + 20 + 40);
  p.flush();
  assert.deepEqual(at(), [l0 - 100, t0 + 40], 'moves by the pointer');
  pointer(head, 'pointermove', -900, -900);
  p.flush();
  assert.deepEqual(at(), [EDGE, EDGE], 'clamped to 12px inside the window (top left)');
  pointer(head, 'pointermove', 5000, 5000);
  p.flush();
  const c = clampPos({ left: 99999, top: 99999 }, { vw: 1280, vh: 844, h: 0 });
  assert.equal(at()[0], c.left, 'clamped at the right');
  pointer(head, 'pointerup', 5000, 5000);
  p.flush();
  assert.deepEqual(p.popup.moved, { left: c.left, top: c.top }, 'the dragged place is kept');
  await p.done();
});

test('a button in the header is not a drag handle', async () => {
  const p = await open('widget');
  const head = p.head();
  head.setPointerCapture = () => {};
  const before = p.root().style.left;
  const btn = p.root().querySelector('[aria-label="Show it in the preview"]');
  pointer(btn, 'pointerdown', 10, 10);
  p.flush();
  pointer(head, 'pointermove', 400, 400);
  p.flush();
  assert.equal(p.root().style.left, before);
  await p.done();
});

test('close: × and Esc call onclose and give the focus back to the card; an open menu inside takes Esc first', async () => {
  const p = await open('widget');
  p.root().querySelector('[aria-label="Close"]').click();
  assert.deepEqual([p.calls.close, p.calls.focus], [1, 1]);
  const esc = () => {
    const e = new window.Event('keydown', { bubbles: true, cancelable: true });
    e.key = 'Escape';
    p.root().dispatchEvent(e);
    return e;
  };
  esc();
  assert.deepEqual([p.calls.close, p.calls.focus], [2, 2], 'Esc closes it too');
  const menu = document.createElement('button');
  menu.setAttribute('aria-expanded', 'true');
  p.root().querySelector('.settings-popup__body').append(menu);
  esc();
  assert.equal(p.calls.close, 2, 'an open menu inside: Esc is its own, the pop-up stays');
  await p.done();
});

test('Locate asks the bridge for the section or widget by its id', async () => {
  const p = await open('section');
  p.root().querySelector('[aria-label="Show it in the preview"]').click();
  assert.equal(p.calls.located.length, 1);
  assert.match(p.calls.located[0], /\[data-sec="x-1"\]/);
  assert.match(p.calls.located[0], /\[data-widget="x-1"\]/);
  await p.done();
});

test("the line: drawn by the pop-up from the card's head row, in the tone's colour, gone with it", async () => {
  for (const [tone, color, headBox] of [
    ['widget', 'var(--c-widget-accent)', BOX['widget-card__open']],
    ['section', 'var(--c-section-ring)', BOX.card__bar],
  ]) {
    const p = await open(tone);
    const svg = document.querySelector('svg.popup-connector');
    assert.ok(svg, `${tone}: a line`);
    assert.match(svg.getAttribute('style'), new RegExp(color.replace(/[()]/g, '\\$&')));
    const d = svg.querySelector('path')?.getAttribute('d') ?? '';
    const [, , y] = d.match(/^M([\d.]+) ([\d.]+)/) ?? [];
    assert.equal(+y, headBox.top + headBox.height / 2, `${tone}: starts at the head's middle`);
    await p.done();
    assert.equal(document.querySelector('svg.popup-connector'), null, `${tone}: the line goes with it`);
  }
});

test('tabbed popup Form places tablist directly between head and body for section and widget tones', async () => {
  await boot();
  const { Component: Form, mount, unmount, flushSync } = await load('fields/Form.svelte');
  const { createLive } = await loadModule('state/live.svelte.js');
  const store = createStore();
  store.load({ 'pages/pag-home.json': { version: 1, kind: 'page', id: 'pag-home', sections: [] } });
  const live = createLive(store);

  for (const tone of ['section', 'widget']) {
    const target = document.createElement('div');
    document.body.append(target);
    const app = mount(Form, {
      target,
      props: {
        schema: {
          id: `${tone}-test`,
          title: 'Settings',
          surface: 'popup',
          element: 'x-1',
          save: 'pages/pag-home.json#',
          tabs: [
            { id: 'first', label: 'First', fields: [] },
            { id: 'second', label: 'Second', fields: [] },
          ],
        },
        live,
        tone,
        icon: tone === 'widget' ? 'star' : 'grip-lines',
        popup: createPopup(memory()),
        onclose: () => {},
        card: () => null,
      },
    });
    flushSync();
    await new Promise((r) => setTimeout(r, 5));
    flushSync();

    const root = document.querySelector('.settings-popup');
    const head = root.querySelector('.settings-popup__head');
    const body = root.querySelector('.settings-popup__body');
    const tablist = root.querySelector('[role="tablist"]');

    assert.ok(tablist, `${tone}: renders a tablist`);
    assert.equal(tablist.parentElement, root, `${tone}: tablist is a direct child of popup`);
    assert.equal(head.nextElementSibling, tablist, `${tone}: tablist sits right after head`);
    assert.equal(tablist.nextElementSibling, body, `${tone}: body sits right after tablist`);
    assert.equal(body.querySelector('[role="tablist"]'), null, `${tone}: tablist is not inside body`);

    await unmount(app);
    await new Promise((r) => setTimeout(r, 5));
    target.remove();
  }
});
