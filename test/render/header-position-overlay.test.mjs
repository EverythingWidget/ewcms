import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { header } from '../../src/render/shell/header.js';
import { checkContent } from '../../src/render/check/validate.js';
import { HEADER, THEME } from '../../src/render/content/files.js';
import { HEADER_POSITIONS, headerLookOf } from '../../src/render/theme/header-look.js';
import { applyHeaderSurface } from '../../src/editor/theme-vars.js';
import { headerKey } from '../../src/editor/lib/needs-reload.js';
import { watchHeaderOverlay } from '../../src/client/modules/navbar.js';

const baseCtx = (extraHeader = {}) => ({
  site: { name: 'Demo', social: [] },
  header: headerLookOf({ version: 1 }, { version: 1, header: [], ...extraHeader }),
  routes: [],
  strings: { header: { main: 'Main', menu: 'Menu', close: 'Close', phone: 'Menu' } },
});

const headerEl = (html) => parseHTML(html).document.querySelector('header');

test('checkContent accepts valid header position and overlay and rejects invalid values', () => {
  for (const position of HEADER_POSITIONS) {
    assert.deepEqual(checkContent(HEADER, { version: 1, position }), []);
  }
  for (const overlay of [true, false]) {
    assert.deepEqual(checkContent(HEADER, { version: 1, overlay }), []);
  }
  for (const bad of ['sticky', 'absolute', '', 1, true]) {
    assert.ok(
      checkContent(HEADER, { version: 1, position: bad }).some((p) => p.includes('"position"')),
    );
  }
  for (const bad of ['true', 'yes', 1, null, {}]) {
    assert.ok(
      checkContent(HEADER, { version: 1, overlay: bad }).some((p) => p.includes('"overlay"')),
    );
  }
});

test('rendered <header> emits data-position and data-overlay only when set and keeps defaults byte-identical', () => {
  for (const extra of [{}, { socialIcons: true }]) {
    const plain = header(baseCtx(extra));
    const explicitDefaults = header(baseCtx({ ...extra, position: 'fixed', overlay: false }));
    assert.equal(explicitDefaults, plain);

    const plainEl = headerEl(plain);
    assert.equal(plainEl.getAttribute('data-position'), null);
    assert.equal(plainEl.hasAttribute('data-overlay'), false);

    const staticEl = headerEl(header(baseCtx({ ...extra, position: 'static' })));
    assert.equal(staticEl.getAttribute('data-position'), 'static');
    assert.equal(staticEl.hasAttribute('data-overlay'), false);

    const overlayEl = headerEl(header(baseCtx({ ...extra, overlay: true })));
    assert.equal(overlayEl.getAttribute('data-position'), null);
    assert.equal(overlayEl.hasAttribute('data-overlay'), true);

    const bothEl = headerEl(header(baseCtx({ ...extra, position: 'static', overlay: true })));
    assert.equal(bothEl.getAttribute('data-position'), 'static');
    assert.equal(bothEl.hasAttribute('data-overlay'), true);
  }
});

test('watchHeaderOverlay toggles data-scrolled on scroll only when data-overlay is set', () => {
  const { document, window } = parseHTML('<header data-header data-overlay></header>');
  const el = document.querySelector('[data-header]');
  let y = 0;
  Object.defineProperty(window, 'scrollY', { get: () => y, configurable: true });

  const stop = watchHeaderOverlay(document);
  assert.equal(el.hasAttribute('data-scrolled'), false);

  y = 40;
  window.dispatchEvent(new window.Event('scroll'));
  assert.equal(el.hasAttribute('data-scrolled'), true);

  y = 0;
  window.dispatchEvent(new window.Event('scroll'));
  assert.equal(el.hasAttribute('data-scrolled'), false);

  el.removeAttribute('data-overlay');
  y = 80;
  window.dispatchEvent(new window.Event('scroll'));
  assert.equal(el.hasAttribute('data-scrolled'), false);

  stop();
});

test('applyHeaderSurface updates data-position and data-overlay in place and headerKey treats them as live', () => {
  const base = { header: [{ label: 'Home' }] };
  assert.equal(
    headerKey({ [HEADER]: { ...base, position: 'static', overlay: true } }),
    headerKey({ [HEADER]: base }),
  );

  const { document } = parseHTML('<header data-header></header>');
  const el = document.querySelector('[data-header]');
  applyHeaderSurface(document, { position: 'static', overlay: true });
  assert.equal(el.getAttribute('data-position'), 'static');
  assert.equal(el.hasAttribute('data-overlay'), true);

  applyHeaderSurface(document, { position: 'fixed', overlay: false });
  assert.equal(el.getAttribute('data-position'), null);
  assert.equal(el.hasAttribute('data-overlay'), false);
});

test('Header › Style edits position and overlay in header.json and omits defaults', async () => {
  const { createStore } = await import('../../src/editor/store.js');
  const { cleanup, document, load, loadModule, window } = await import('../helpers/dom.mjs');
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
  const store = createStore();
  store.load({ [HEADER]: { version: 1, header: [] }, [THEME]: { version: 1 } });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const { Component, mount, flushSync } = await load('content/HeaderPart.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, { target, props: { live, actions: {}, tab: 'style' } });
  flushSync();

  const clickOption = (groupLabel, text) => {
    const group = target.querySelector(`[role="radiogroup"][aria-label="${groupLabel}"]`);
    assert.ok(group, `expected radiogroup ${groupLabel}`);
    const btn = [...group.querySelectorAll('[role="radio"]')].find(
      (b) => b.textContent.trim() === text,
    );
    assert.ok(btn, `expected option ${text} in ${groupLabel}`);
    btn.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
    flushSync();
  };

  clickOption('Position', 'Static');
  assert.equal(store.get(HEADER, '/position'), 'static');

  clickOption('Position', 'Fixed');
  assert.equal(store.get(HEADER, '/position'), undefined);

  const overlaySwitch = target.querySelector('[role="switch"][aria-label="Overlay hero"]');
  assert.ok(overlaySwitch, 'expected Overlay hero switch');
  const toggle = (el) => {
    el.checked = !el.checked;
    el.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  toggle(overlaySwitch);
  flushSync();
  assert.equal(store.get(HEADER, '/overlay'), true);

  toggle(overlaySwitch);
  flushSync();
  assert.equal(store.get(HEADER, '/overlay'), undefined);

  await cleanup();
});
