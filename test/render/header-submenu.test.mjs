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

test('#52: link-less dropdown parent validates and renders cleanly in dropdown and mega styles', async () => {
  const { collectProblems } = await import('../../src/render/warn.js');

  assert.deepEqual(
    checkContent('header.json', {
      version: 1,
      header: [
        {
          id: 'mn-beh1',
          children: [{ id: 'mn-acne', page: 'pag-acne' }],
        },
        {
          id: 'mn-src1',
          items: 'work',
        },
      ],
    }),
    [],
  );

  const leafProblems = checkContent('header.json', {
    version: 1,
    header: [{ id: 'mn-leaf' }],
  });
  assert.ok(leafProblems.length > 0);

  const emptyChildrenProblems = checkContent('header.json', {
    version: 1,
    header: [{ id: 'mn-empt', children: [] }],
  });
  assert.ok(emptyChildrenProblems.length > 0);

  const badLinkOnDropdown = checkContent('header.json', {
    version: 1,
    header: [
      {
        id: 'mn-bad1',
        href: 'javascript:alert(1)',
        children: [{ id: 'mn-acne', page: 'pag-acne' }],
      },
    ],
  });
  assert.ok(badLinkOnDropdown.length > 0);

  const makeCtx = (submenuStyle) => ({
    site: { name: 'Unic Derma', social: [] },
    header: headerLookOf(
      { version: 1, header: submenuStyle ? { submenuStyle } : {} },
      {
        version: 1,
        header: [
          {
            id: 'mn-beh1',
            label: 'Behandelingen',
            all: 'Alle behandelingen',
            children: [
              { id: 'mn-acne', label: 'Acne', page: 'pag-acne' },
              { id: 'mn-laser', label: 'Laser', page: 'pag-laser' },
            ],
          },
        ],
      },
    ),
    routes: [
      { id: 'home', pid: 'pag-home', path: '/', name: 'Home' },
      { id: 'acne', pid: 'pag-acne', path: '/treatments/acne/', name: 'Acne' },
      { id: 'laser', pid: 'pag-laser', path: '/treatments/laser/', name: 'Laser' },
    ],
    strings: {},
    sources: {},
  });

  const ddCtx = makeCtx('dropdown');
  let ddHtml = '';
  const ddProblems = collectProblems(() => {
    ddHtml = header(ddCtx) + phoneMenu(ddCtx);
  });
  assert.deepEqual(ddProblems, []);
  const ddDoc = parseHTML(ddHtml).document;
  const toggle = ddDoc.querySelector('[data-dropdown-toggle]');
  assert.ok(toggle);
  assert.equal(toggle.getAttribute('data-nav-section'), '/treatments/acne/,/treatments/laser/');
  assert.equal(ddDoc.querySelector('.dropdown__all'), null);
  assert.equal(ddDoc.querySelector('.dropdown__divider'), null);
  assert.ok(ddDoc.querySelector('[data-mmenu-toggle]'));
  assert.equal(ddDoc.querySelector('.mmenu__all'), null);

  const megaCtx = makeCtx('mega');
  let megaHtml = '';
  const megaProblems = collectProblems(() => {
    megaHtml = header(megaCtx) + phoneMenu(megaCtx);
  });
  assert.deepEqual(megaProblems, []);
  const megaDoc = parseHTML(megaHtml).document;
  assert.equal(megaDoc.querySelector('.dropdown__all'), null);
  const megaHeading = megaDoc.querySelector('.mmenu__group .mmenu__big');
  assert.ok(megaHeading);
  assert.equal(megaHeading.tagName, 'SPAN');
  assert.equal(megaHeading.getAttribute('href'), null);
});

test('#52: HeaderPart enables optional Link switch on dropdown items and hides item.all when unlinked', async () => {
  const { createStore } = await import('../../src/editor/store.js');
  const { LANG_HEADER } = await import('../../src/render/content/files.js');
  const { cleanup, document, load, loadModule, window } = await import('../helpers/dom.mjs');
  Object.assign(globalThis, {
    innerWidth: 1024,
    innerHeight: 768,
    CSS: { escape: (s) => String(s) },
    addEventListener: () => {},
    removeEventListener: () => {},
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  });
  const store = createStore();
  store.load({
    [HEADER]: {
      version: 1,
      header: [
        {
          id: 'mn-beh1',
          page: 'pag-treat',
          newTab: true,
          children: [{ id: 'mn-acne', page: 'pag-acne' }],
        },
      ],
    },
    [LANG_HEADER]: {
      version: 1,
      labels: { 'mn-beh1': 'Behandelingen', 'mn-acne': 'Acne' },
    },
    [THEME]: { version: 1 },
  });
  const { createLive } = await loadModule('state/live.svelte.js');
  const { openMenuItem, closeMenuItem } = await loadModule('state/ui.svelte.js');
  const live = createLive(store);
  const { Component, mount, unmount, flushSync } = await load('content/HeaderPart.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target, props: { live, actions: {}, tab: 'menu' } });
  openMenuItem([0]);
  flushSync();

  const linkSwitch = document.querySelector('input[role="switch"][aria-label="Link"]');
  assert.ok(linkSwitch);
  assert.equal(linkSwitch.checked, true);
  assert.match(document.body.textContent, /Link to the page at the top of the dropdown/);

  linkSwitch.checked = false;
  linkSwitch.dispatchEvent(new window.Event('change', { bubbles: true }));
  flushSync();

  const item = store.get(HEADER, '/header/0');
  assert.equal(item.page, undefined);
  assert.equal(item.item, undefined);
  assert.equal(item.href, undefined);
  assert.equal(item.newTab, undefined);
  assert.doesNotMatch(document.body.textContent, /Link to the page at the top of the dropdown/);

  closeMenuItem();
  flushSync();
  unmount(app);
  target.remove();
  await cleanup();
});
