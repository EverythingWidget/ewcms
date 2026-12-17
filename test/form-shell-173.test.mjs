// Form (#173, Part 1, unwired): the shell from the declared surface, tabs, the screen of an inline
// form, the popup's line to its element, the popup state, and Esc (popups and dialogs only).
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
window.Element.prototype.getBoundingClientRect = function () {
  return this.hasAttribute('data-popup-source')
    ? { left: 0, right: 200, top: 100, bottom: 140, width: 200, height: 40 }
    : { left: 500, right: 880, top: 100, bottom: 400, width: 380, height: 300 };
};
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

const FILE = 'pages/pag-home.json';
const tick = () => new Promise((r) => setTimeout(r, 0));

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
const schema = (extra = {}) => ({
  id: 'pag-home',
  title: 'Page settings',
  save: FILE,
  fields: FIELDS,
  ...extra,
});

async function mountForm(props) {
  const { Component, mount, unmount, flushSync } = await load('fields/Form.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target, props: { live: await liveFor(), bridge: {}, ...props } });
  flushSync();
  return {
    target,
    flushSync,
    done: () => {
      unmount(app);
      target.remove();
      for (const n of document.body.querySelectorAll('svg')) n.remove();
    },
  };
}

const inputValues = (root) => [...root.querySelectorAll('input')].map((i) => i.value);
const key = (el, k) => {
  const e = new window.Event('keydown', { bubbles: true, cancelable: true });
  e.key = k;
  el.dispatchEvent(e);
};

test('two tabs show a tab bar and switch; one tab shows none', async () => {
  const two = await mountForm({
    schema: schema({
      fields: undefined,
      tabs: [
        { id: 'content', label: 'Content', fields: [FIELDS[0]] },
        {
          id: 'layout',
          label: 'Layout',
          fields: [{ pointer: '/sub', label: 'Width', type: 'text' }],
        },
      ],
    }),
  });
  const tabs = [...two.target.querySelectorAll('[role="tab"]')];
  assert.deepEqual(
    tabs.map((t) => t.textContent.trim()),
    ['Content', 'Layout'],
  );
  assert.deepEqual(inputValues(two.target), ['Home']);
  tabs[1].dispatchEvent(new window.Event('click', { bubbles: true }));
  two.flushSync();
  assert.deepEqual(inputValues(two.target), ['Sub']);
  assert.equal(tabs[1].getAttribute('aria-selected'), 'true');
  two.done();

  const one = await mountForm({
    schema: schema({ fields: undefined, tabs: [{ id: 'only', label: 'Only', fields: FIELDS }] }),
  });
  assert.equal(one.target.querySelectorAll('[role="tab"]').length, 0);
  assert.deepEqual(inputValues(one.target), ['Home', 'Sub']);
  one.done();
});

test('the same schema renders as dialog, popup and inline with the same fields', async () => {
  const seen = {};
  for (const surface of ['dialog', 'popup', 'inline']) {
    const f = await mountForm({ schema: schema({ surface }) });
    seen[surface] = inputValues(document.body);
    assert.deepEqual(seen[surface], ['Home', 'Sub'], surface);
    f.done();
  }
  assert.deepEqual(seen.dialog, seen.inline);
  assert.deepEqual(seen.popup, seen.inline);
});

test('an inline form is drawn in the screen given by at', async () => {
  const screen = document.createElement('section');
  document.body.append(screen);
  const f = await mountForm({ schema: schema({ surface: 'inline' }), at: 'page-style' });
  screen.append(f.target);
  const root = screen.querySelector('[data-at="page-style"]');
  assert.ok(root, 'the inline form names its screen');
  assert.deepEqual(inputValues(root), ['Home', 'Sub']);
  assert.equal(document.body.querySelector('dialog'), null);
  screen.remove();
});

test('a popup with a corresponding element draws the line; one without does not', async () => {
  const source = document.createElement('div');
  source.setAttribute('data-popup-source', 'wdg-1');
  document.body.append(source);
  const lines = () =>
    [...document.body.querySelectorAll('svg path')].filter((p) => p.getAttribute('d'));

  const withEl = await mountForm({ schema: schema({ surface: 'popup', element: 'wdg-1' }) });
  for (let i = 0; i < 10 && !lines().length; i++) await tick();
  await tick();
  assert.equal(lines().length, 1, 'a line to the element');
  withEl.done();
  await tick();

  const without = await mountForm({ schema: schema({ surface: 'popup' }) });
  for (let i = 0; i < 5; i++) await tick();
  assert.equal(lines().length, 0, 'no line');
  without.done();
  source.remove();
});

test('a popup opening animation never delays the state', async () => {
  const f = await mountForm({ schema: schema({ surface: 'popup' }) });
  // right after the mount, before any animation frame ran
  assert.deepEqual(inputValues(document.body), ['Home', 'Sub']);
  f.done();
});

test('Esc closes a popup and a dialog, not an inline form', async () => {
  let closed = 0;
  const pop = await mountForm({ schema: schema({ surface: 'popup' }), onclose: () => closed++ });
  const popEl = document.body.querySelector('[aria-label="Page settings settings"]');
  key(popEl, 'Escape');
  assert.equal(closed, 1, 'the popup closes on Esc');
  pop.done();

  const stack = await loadModule('dialogs.svelte.js');
  const dlg = await mountForm({ schema: schema({ surface: 'dialog' }), name: 'about' });
  stack.openDialog('about');
  stack.syncDialogs();
  dlg.flushSync();
  await tick();
  const d = document.body.querySelector('dialog');
  assert.ok(d?.hasAttribute('open'), 'the dialog is open');
  const e = new window.Event('cancel', { cancelable: true });
  d.dispatchEvent(e);
  if (!e.defaultPrevented) d.close();
  dlg.flushSync();
  assert.equal(stack.isOpen('about'), false, 'the dialog closes on Esc');
  dlg.done();

  closed = 0;
  const inl = await mountForm({ schema: schema({ surface: 'inline' }), onclose: () => closed++ });
  key(inl.target.querySelector('input'), 'Escape');
  inl.flushSync();
  assert.equal(closed, 0);
  assert.deepEqual(inputValues(inl.target), ['Home', 'Sub'], 'the inline form stays');
  inl.done();
});

test('a widget and a section popup open from their form link, and Esc closes them (#175)', async () => {
  const at = await loadModule('at.js');
  const state = await loadModule('ui.svelte.js');
  for (const [kind, id, isOpen, close] of [
    ['widget', 'wdg-1', () => state.ui.popup, state.closeWidgetPopup],
    ['section', 'sec-1', () => !!state.ui.section, state.closeSectionPopup],
  ]) {
    assert.equal(at.openPopupForm({ surface: 'popup', target: { kind, id } }), true);
    assert.ok(isOpen(), kind + ': its popup is open');
    const pop = await mountForm({ schema: schema({ id, surface: 'popup' }), onclose: close });
    key(document.body.querySelector('[aria-label="Page settings settings"]'), 'Escape');
    pop.flushSync();
    assert.equal(isOpen(), false, kind + ': Esc closes it');
    pop.done();
  }
});
