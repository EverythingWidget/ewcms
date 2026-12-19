import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { header, phoneMenu } from '../../src/render/shell/header.js';
import { checkContent } from '../../src/render/check/validate.js';
import { HEADER, THEME } from '../../src/render/content/files.js';
import { HEADER_SUBMENU_STYLES, headerLookOf } from '../../src/render/theme/header-look.js';
import { headerKey } from '../../src/editor/lib/needs-reload.js';

const routes = [
  { id: 'home', path: '/', name: 'Home' },
  { id: 'pag-treat', path: '/treatments/', name: 'Treatments' },
  { id: 'pag-acne', path: '/treatments/acne/', name: 'Acne' },
  { id: 'pag-laser', path: '/treatments/laser/', name: 'Laser' },
  { id: 'pag-about', path: '/about/', name: 'About' },
];

const ctxWith = (headerLook = {}) => ({
  site: { name: 'Unic Derma', social: [] },
  header: headerLookOf(
    { version: 1, header: headerLook },
    {
      version: 1,
      header: [
        { id: 'mn-home', label: 'Home', href: '/' },
        {
          id: 'mn-treat',
          label: 'Treatments',
          href: '/treatments/',
          all: 'All treatments',
          children: [
            { id: 'mn-acne', label: 'Acne', href: '/treatments/acne/' },
            { id: 'mn-laser', label: 'Laser', href: '/treatments/laser/' },
          ],
        },
        { id: 'mn-about', label: 'About', href: '/about/' },
      ],
      cta: { show: true, label: 'Book now', href: '/about/' },
    },
  ),
  routes,
  strings: { header: { main: 'Main', menu: 'Menu', close: 'Close', phone: 'Menu' } },
});

test('checkContent accepts dropdown and mega submenuStyle and rejects unknown values', () => {
  for (const submenuStyle of HEADER_SUBMENU_STYLES) {
    assert.deepEqual(checkContent(THEME, { version: 1, header: { submenuStyle } }), []);
  }
  for (const bad of ['popover', 'drawer', 1, true, '']) {
    assert.ok(
      checkContent(THEME, { version: 1, header: { submenuStyle: bad } }).some((p) =>
        p.includes('"submenuStyle"'),
      ),
    );
  }
});

test('default and dropdown render anchored card submenu with all link at bottom and Mobile A toggle', () => {
  for (const look of [{}, { submenuStyle: 'dropdown' }]) {
    const ctx = ctxWith(look);
    const hDoc = parseHTML(header(ctx)).document;
    const dd = hDoc.querySelector('[data-dropdown]');
    assert.ok(dd.classList.contains('dropdown--card'));
    assert.equal(dd.classList.contains('glass'), false);
    assert.equal(dd.querySelector('.dropdown__head'), null);
    const rows = [...dd.querySelectorAll('.dropdown__row')].map((a) => a.textContent.trim());
    assert.deepEqual(rows, ['Acne', 'Laser']);
    const list = dd.querySelector('.dropdown__list');
    const divider = dd.querySelector('.dropdown__divider');
    const all = dd.querySelector('.dropdown__all');
    assert.ok(list && divider && all);
    const children = [...dd.children];
    assert.ok(children.indexOf(list) < children.indexOf(divider));
    assert.ok(children.indexOf(divider) < children.indexOf(all));

    const mDoc = parseHTML(phoneMenu(ctx)).document;
    const toggle = mDoc.querySelector('[data-mmenu-toggle]');
    assert.ok(toggle);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    const sub = mDoc.getElementById(toggle.getAttribute('aria-controls'));
    assert.ok(sub);
    assert.equal(sub.hidden, true);
    const subLinks = [...sub.querySelectorAll('a')].map((a) => a.textContent.trim());
    assert.deepEqual(subLinks, ['Acne', 'Laser', 'All treatments →']);
  }
});

test('submenuStyle mega renders legacy glass multi-column dropdown and legacy phone menu', () => {
  const ctx = ctxWith({ submenuStyle: 'mega' });
  const hDoc = parseHTML(header(ctx)).document;
  const dd = hDoc.querySelector('[data-dropdown]');
  assert.ok(dd.classList.contains('glass'));
  assert.equal(dd.classList.contains('dropdown--card'), false);
  assert.ok(dd.querySelector('.dropdown__cols'));
  assert.ok(dd.querySelector('.dropdown__head'));

  const mDoc = parseHTML(phoneMenu(ctx)).document;
  assert.equal(mDoc.querySelector('[data-mmenu-toggle]'), null);
  assert.ok(mDoc.querySelector('.mmenu__panel.glass'));
  assert.ok(mDoc.querySelector('.mmenu__head'));
});

test('headerKey changes when theme submenuStyle changes', () => {
  const base = { [HEADER]: { version: 1, header: [] }, [THEME]: { version: 1 } };
  const mega = {
    [HEADER]: { version: 1, header: [] },
    [THEME]: { version: 1, header: { submenuStyle: 'mega' } },
  };
  assert.notEqual(headerKey(base), headerKey(mega));
});

test('Header › Style sets submenuStyle to mega and omits default dropdown', async () => {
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

  const clickOption = (text) => {
    const group = target.querySelector('[role="radiogroup"][aria-label="Submenu style"]');
    assert.ok(group);
    const btn = [...group.querySelectorAll('[role="radio"]')].find(
      (b) => b.textContent.trim() === text,
    );
    assert.ok(btn);
    btn.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
    flushSync();
  };

  clickOption('Mega menu');
  assert.equal(store.get(THEME, '/header/submenuStyle'), 'mega');

  clickOption('Dropdown');
  assert.equal(store.get(THEME, '/header/submenuStyle'), undefined);

  await cleanup();
});
