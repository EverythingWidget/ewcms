import { mock } from 'bun:test';
mock.module('@site-content/animations.json', () => ({ default: { transitions: {} } }));
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { loadContent } from '../../src/cli/content.mjs';
import { buildRoutes } from '../../src/render/content/routes.js';
import { header, phoneToggleOf } from '../../src/render/shell/header.js';
import { checkContent } from '../../src/render/check/validate.js';
import { headerFormSchema } from '../../src/editor/forms/panels.js';
import { SITE_A } from '../fixtures/index.mjs';

const base = loadContent(SITE_A);
const { routes } = buildRoutes(base);
const toggleOf = (phoneToggle, strings) => {
  const content = {
    ...base,
    header: { ...base.header, phoneToggle },
    ...(strings ? { strings } : {}),
  };
  const html = header({ ...content, routes });
  return parseHTML('<!doctype html><html><body>' + html + '</body></html>').document.querySelector(
    '[data-menu-toggle]',
  );
};

test('phoneToggleOf: defaults style to minimal, accepts square and circle, falls back on unknown values', () => {
  assert.equal(phoneToggleOf(undefined).style, 'minimal');
  assert.equal(phoneToggleOf({}).style, 'minimal');
  assert.equal(phoneToggleOf({ phoneToggle: { style: 'minimal' } }).style, 'minimal');
  assert.equal(phoneToggleOf({ phoneToggle: { style: 'square' } }).style, 'square');
  assert.equal(phoneToggleOf({ phoneToggle: { style: 'circle' } }).style, 'circle');
  assert.equal(phoneToggleOf({ phoneToggle: { style: 'pill' } }).style, 'minimal');
});

test('phone toggle: with no phoneToggle it is the hamburger icon only, named "Menu"', () => {
  const btn = toggleOf(undefined);
  assert.equal(btn.querySelector('.menu-toggle__label'), null);
  const icon = btn.querySelector('.menu-toggle__icon');
  assert.equal(icon.dataset.icon, 'hamburger');
  assert.equal(icon.querySelectorAll('i').length, 3);
  assert.equal(btn.getAttribute('aria-label'), 'Menu');
  assert.equal(btn.dataset.style, 'minimal');
  assert.equal(btn.classList.contains('glass'), false);
});

test('phone toggle: icon-only button emits data-style and omits glass; text mode keeps glass and omits data-style', () => {
  for (const style of ['minimal', 'square', 'circle']) {
    const btn = toggleOf({ mode: 'icon', style });
    assert.equal(btn.dataset.style, style);
    assert.equal(btn.classList.contains('glass'), false);
  }
  const textBtn = toggleOf({ mode: 'text', style: 'circle' });
  assert.equal(textBtn.hasAttribute('data-style'), false);
  assert.equal(textBtn.classList.contains('glass'), true);
});

test('phone toggle: the site strings name the icon button', () => {
  const btn = toggleOf(undefined, { header: { menu: 'Menú', close: 'Cerrar' } });
  assert.equal(btn.getAttribute('aria-label'), 'Menú');
  assert.equal(btn.dataset.openLabel, 'Cerrar');
});

test('phone toggle: mode "text" renders the text label and no icon', () => {
  const btn = toggleOf({ mode: 'text' });
  assert.equal(btn.querySelector('.menu-toggle__icon'), null);
  assert.equal(btn.querySelector('.menu-toggle__label').textContent.trim(), 'Menu');
  assert.equal(btn.hasAttribute('aria-label'), false);
});

test('phone toggle: each icon renders its own closed-state shape', () => {
  const shape = (icon) => {
    const el = toggleOf({ mode: 'icon', icon }).querySelector('.menu-toggle__icon');
    return [el.dataset.icon, el.querySelectorAll('i').length];
  };
  assert.deepEqual(shape('hamburger'), ['hamburger', 3]);
  assert.deepEqual(shape('lines'), ['lines', 2]);
  assert.deepEqual(shape('plus'), ['plus', 2]);
  assert.deepEqual(shape('chevron'), ['chevron', 2]);
});

test('header.json check: phoneToggle mode, icon and style must be known values', () => {
  const problems = (phoneToggle) =>
    checkContent('header.json', { version: 1, menu: [], phoneToggle });
  assert.deepEqual(problems(undefined), []);
  assert.deepEqual(problems({}), []);
  assert.deepEqual(problems({ mode: 'text' }), []);
  for (const icon of ['hamburger', 'lines', 'plus', 'chevron'])
    assert.deepEqual(problems({ mode: 'icon', icon }), []);
  for (const style of ['minimal', 'square', 'circle'])
    assert.deepEqual(problems({ mode: 'icon', style }), []);
  assert.match(problems({ mode: 'image' })[0], /phoneToggle\.mode must be one of "icon", "text"/);
  assert.match(problems({ icon: 'star' })[0], /phoneToggle\.icon must be one of/);
  assert.match(
    problems({ style: 'pill' })[0],
    /phoneToggle\.style must be one of "minimal", "square", "circle"/,
  );
  assert.match(problems('icon')[0], /"phoneToggle" must be an object/);
  assert.match(problems({ colour: 'red' })[0], /"colour" is not a phoneToggle key/);
});

test('headerFormSchema: includes /phoneToggle/style with value in icon mode and hides it in text mode', async () => {
  const { createStore } = await import('../../src/editor/store.js');
  const { HEADER: H, THEME: T } = await import('../../src/render/content/files.js');
  const makeLive = (phoneToggle) => {
    const store = createStore();
    store.load({
      [H]: { version: 1, menu: [], ...(phoneToggle ? { phoneToggle } : {}) },
      [T]: { version: 1 },
    });
    return {
      store,
      get: (file, ptr) => store.get(file, ptr),
      current: (file) => store.get(file, ''),
    };
  };
  const { formFields } = await import('../../src/editor/forms/schema.js');
  const iconFields = formFields(
    headerFormSchema(makeLive({ mode: 'icon', style: 'square' }), { tab: 'elements' }),
  );
  const styleField = iconFields.find((f) => f.pointer === '/phoneToggle/style');
  assert.ok(styleField);
  assert.equal(styleField.value, 'square');

  const defaultFields = formFields(headerFormSchema(makeLive(undefined), { tab: 'elements' }));
  assert.equal(defaultFields.find((f) => f.pointer === '/phoneToggle/style')?.value, 'minimal');

  const textFields = formFields(
    headerFormSchema(makeLive({ mode: 'text', style: 'circle' }), { tab: 'elements' }),
  );
  assert.equal(
    textFields.find((f) => f.pointer === '/phoneToggle/style'),
    undefined,
  );
});

test('phone toggle: opening the menu gives the close state and the name "Close", closing restores "Menu"', async () => {
  const { document, window } = await import('../helpers/dom.mjs');
  const { phoneMenu } = await import('../../src/render/shell/header.js');
  const content = { ...base, header: { ...base.header, phoneToggle: { icon: 'plus' } } };
  const ctx = { ...content, routes };
  document.body.innerHTML = header(ctx) + phoneMenu(ctx);
  window.history = { scrollRestoration: 'auto' };
  Object.assign(globalThis, {
    document,
    window,
    history: window.history,
    requestAnimationFrame: (f) => setTimeout(f, 16),
    cancelAnimationFrame: clearTimeout,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    matchMedia: () => ({ addEventListener() {}, matches: false }),
  });
  const { initMenu } = await import('../../src/client/modules/menu.js');
  initMenu();
  const btn = document.querySelector('[data-menu-toggle]');
  const click = () => {
    try {
      btn.dispatchEvent(new window.Event('click', { bubbles: true }));
    } catch {
      // linkedom has no CSS engine, so the menu's GSAP reveal throws after the toggle state is set
    }
  };
  click();
  assert.equal(btn.getAttribute('aria-expanded'), 'true');
  assert.equal(btn.getAttribute('aria-label'), 'Close');
  click();
  assert.equal(btn.getAttribute('aria-expanded'), 'false');
  assert.equal(btn.getAttribute('aria-label'), 'Menu');
});

test('Header panel: the "Phone menu" collapsible switches between the icon pickers and the two label fields', async () => {
  const { createStore } = await import('../../src/editor/store.js');
  const { HEADER: H, STRINGS: S } = await import('../../src/render/content/files.js');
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
  store.load({ [H]: { version: 1, menu: [] }, [S]: { version: 1 } });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const { Component, mount, flushSync } = await load('content/HeaderPart.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, { target, props: { live, actions: {}, tab: 'content' } });
  flushSync();
  const click = (el) => {
    el.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
    flushSync();
  };
  const group = (name) =>
    [...target.querySelectorAll('[role="radiogroup"]')].find(
      (g) => g.getAttribute('aria-label') === name,
    );
  const radio = (g, text) =>
    [...g.querySelectorAll('[role="radio"]')].find(
      (b) => (b.getAttribute('aria-label') || b.textContent.trim()) === text,
    );
  const collapsible = [...target.querySelectorAll('*')].find(
    (el) => el.children.length === 0 && el.textContent.trim() === 'Phone menu',
  );
  assert.ok(collapsible, 'the collapsible is titled "Phone menu"');
  assert.ok(group('Icon'), 'Icon mode shows the icon picker');
  assert.ok(group('Button style'), 'Icon mode shows the button style picker');
  assert.equal(radio(group('Icon'), 'Hamburger').getAttribute('aria-checked'), 'true');
  assert.equal(radio(group('Button style'), 'Minimal').getAttribute('aria-checked'), 'true');
  assert.equal(
    [...target.querySelectorAll('input')].some((i) =>
      i.closest('.field')?.textContent.includes('Menu button'),
    ),
    false,
  );

  click(radio(group('Icon'), 'Plus'));
  assert.deepEqual(store.get(H, '/phoneToggle'), { icon: 'plus' });

  click(radio(group('Button style'), 'Circle'));
  assert.deepEqual(store.get(H, '/phoneToggle'), { icon: 'plus', style: 'circle' });

  click(radio(group('Phone menu button'), 'Text'));
  assert.deepEqual(store.get(H, '/phoneToggle'), { icon: 'plus', style: 'circle', mode: 'text' });
  assert.equal(group('Icon'), undefined);
  assert.equal(group('Button style'), undefined);
  const field = (title) =>
    [...target.querySelectorAll('input')].find((i) =>
      i.closest('.field')?.textContent.includes(title),
    );
  assert.ok(field('Menu button (phones)'));
  const close = field('Close button (phones)');
  assert.ok(close);
  close.value = 'Sluiten';
  close.dispatchEvent(new window.Event('input', { bubbles: true }));
  close.dispatchEvent(new window.Event('change', { bubbles: true }));
  flushSync();
  assert.equal(store.get(S, '/header/close'), 'Sluiten');

  click(radio(group('Phone menu button'), 'Icon'));
  assert.equal(radio(group('Icon'), 'Plus').getAttribute('aria-checked'), 'true');
  assert.equal(radio(group('Button style'), 'Circle').getAttribute('aria-checked'), 'true');
  await cleanup();
});
