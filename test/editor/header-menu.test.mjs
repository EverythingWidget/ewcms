import test from 'node:test';
import assert from 'node:assert/strict';
import { loadContent } from '../../src/cli/content.mjs';
import { buildRoutes } from '../../src/render/content/routes.js';
import { header, phoneMenu } from '../../src/render/shell/header.js';
import { setEditable } from '../../src/render/helpers.js';
import { checkContent } from '../../src/render/check/validate.js';
import {
  MENU_DEFAULT,
  checkMenu,
  menuOf,
  menuStored,
  menuStyle,
} from '../../src/render/shell/header-menu.js';
import { HEADER } from '../../src/render/content/files.js';
import { createStore } from '../../src/editor/store.js';
import { MENU_ID, headerOpen, menuWidget, placeMenu } from '../../src/editor/overlay/header-menu.js';
import { applyHeaderMenu } from '../../src/editor/theme-vars.js';
import { headerKey, needsReload } from '../../src/editor/lib/needs-reload.js';
import { shownPlace, tagHtml } from '../../src/editor/overlay/widget-tag.js';
import { sizeOf } from '../../src/render/layout/index.js';
import { SITE_A } from '../fixtures/index.mjs';

const base = loadContent(SITE_A);
const ctxWith = (patch) => {
  const content = { ...base, header: { ...base.header, ...patch } };
  return { ...content, routes: buildRoutes(content).routes };
};

test('menuOf: valid keys only; the span kept inside the grid; none set: null', () => {
  assert.equal(menuOf({}), null);
  assert.equal(menuOf({ menuArea: 'x' }), null);
  assert.equal(menuOf({ menuArea: {} }), null);
  assert.deepEqual(menuOf({ menuArea: { col: 21, span: 60, row: 2, rows: 4 } }), {
    col: 21,
    span: 60,
    row: 2,
    rows: 4,
  });
  assert.deepEqual(menuOf({ menuArea: { col: 0, span: 1.5, row: -1, rows: 'a', extra: 1 } }), null);
  assert.deepEqual(menuOf({ menuArea: { col: 100, span: 60 } }), { col: 100, span: 21 });
});

test('menuStored: defaults are left out; nothing left: undefined (the menu fills the header)', () => {
  assert.deepEqual(MENU_DEFAULT, { col: 1, span: 120, row: 1 });
  const full = { col: 1, span: 120, row: 1, rows: 7 };
  assert.equal(menuStored(full, 7), undefined);
  assert.deepEqual(menuStored(full, 0), { rows: 7 });
  assert.deepEqual(menuStored({ col: 21, span: 60, row: 1, rows: 7 }, 7), { col: 21, span: 60 });
  assert.deepEqual(menuStored({ col: 21, span: 60, row: 2, rows: 3 }, 7), {
    col: 21,
    span: 60,
    row: 2,
    rows: 3,
  });
  assert.deepEqual(menuStored({ col: 21, span: 60, row: 3, rows: 5 }, 7), {
    col: 21,
    span: 60,
    row: 3,
  });
  assert.deepEqual(menuStored({ col: 110, span: 60, row: 1, rows: 7 }, 7), { col: 110, span: 11 });
});

test('menuStyle: the area as the nav\'s variables (--re: the row after its last)', () => {
  assert.equal(menuStyle(null), '');
  assert.equal(menuStyle({ col: 21, span: 60 }), '--c:21;--s:60');
  assert.equal(menuStyle({ col: 21, span: 60, row: 2, rows: 4 }), '--c:21;--s:60;--r:2;--re:6');
  assert.equal(menuStyle({ rows: 3 }), '--re:4');
});

test('header.json validation: menu is an area of whole numbers inside the grid', () => {
  const problems = (menuArea) => checkContent('header.json', { version: 1, menu: [], menuArea });
  assert.deepEqual(problems(undefined), []);
  assert.deepEqual(problems({}), []);
  assert.deepEqual(problems({ col: 21, span: 60, row: 2, rows: 4 }), []);
  assert.match(problems('x')[0], /"menuArea" must be an object/);
  assert.match(problems({ col: 0 })[0], /menuArea\.col must be a whole number from 1 to 120/);
  assert.match(problems({ span: 121 })[0], /menuArea\.span/);
  assert.match(problems({ row: 1.5 })[0], /menuArea\.row/);
  assert.match(problems({ rows: 31 })[0], /menuArea\.rows must be a whole number from 1 to 30/);
  assert.match(problems({ width: 3 })[0], /unknown key "width"/);
  assert.match(problems({ col: 100, span: 60 })[0], /reach past column 120/);
  assert.deepEqual(checkMenu({ menu: [] }), []);
  assert.match(checkContent('header.json', { version: 1, header: [] })[0], /"header" is not a header\.json key/);
});

test('a published page without "menu" renders the header as it always did', () => {
  setEditable(false);
  const html = header(ctxWith({ menuArea: undefined }));
  assert.doesNotMatch(html, /header__grid|data-header-menu|style="--c/);
  assert.match(
    html,
    /<a class="header__logo"[^>]*>[^]*?<\/a>\s*<nav class="nav" aria-label="[^"]*">[^]*<\/nav>\s*<div class="header__right">/,
  );
});

test('with "menu" the nav is an item of the header grid layer, its area on it', () => {
  setEditable(false);
  const html = header(ctxWith({ menuArea: { col: 21, span: 60, row: 2, rows: 3 } }));
  assert.match(
    html,
    /<a class="header__logo"[^>]*>[^]*?<\/a>\s*<div class="header__grid" data-header-grid>\s*<nav class="nav" data-header-menu style="--c:21;--s:60;--r:2;--re:5" aria-label="[^"]*">[^]*<\/nav>\s*<\/div>\s*<div class="header__right">/,
  );
  assert.doesNotMatch(header(ctxWith({ menuArea: { col: 0 } })), /header__grid/);
});

test('the editor always has the layer (the menu is arranged on it), unplaced as the full header', () => {
  setEditable(true);
  try {
    const html = header(ctxWith({ menuArea: undefined }));
    assert.match(html, /<div class="header__grid" data-header-grid>\s*<a class="header__logo"[^]*<\/a>\s*<nav class="nav" data-header-menu data-header-item="menu" aria-label=/);
    assert.doesNotMatch(html, /data-header-menu style=/);
  } finally {
    setEditable(false);
  }
});


test('where the menu sits is put on the preview as typed: no reload', () => {
  const a = { menu: [{ label: 'A' }], rows: 7 };
  const files = (h) => ({ [HEADER]: h });
  assert.equal(headerKey(files({ ...a, menuArea: { col: 5 } })), headerKey(files(a)));
  assert.equal(headerKey(files({ ...a, rows: 9, menuArea: { col: 5 } })), headerKey(files(a)));
  assert.notEqual(headerKey(files({ ...a, menu: [] })), headerKey(files(a)));
  assert.equal(needsReload([HEADER], { header: headerKey(files(a)) !== headerKey(files(a)) }), false);
});

test('applyHeaderMenu: the nav\'s style is the stored area; a drag\'s leftovers go', () => {
  const nav = { style: { cssText: '--c: 3; --s: 9; --fr: 2; --frs: 4; --re: 6' } };
  const doc = { querySelector: (q) => (q === '[data-header-menu]' ? nav : null) };
  applyHeaderMenu(doc, { menuArea: { col: 21, span: 60 } });
  assert.equal(nav.style.cssText, '--c:21;--s:60');
  applyHeaderMenu(doc, {});
  assert.equal(nav.style.cssText, '');
  applyHeaderMenu({ querySelector: () => null }, { menuArea: { col: 2 } });
  applyHeaderMenu(null, {});
});

test('placeMenu: one undo step, the defaults left out, the menu kept in the header', () => {
  const store = createStore();
  store.load({ [HEADER]: { version: 1, menu: [] } });
  const menu = () => store.current[HEADER].menuArea;
  placeMenu(store, { col: 21, span: 60, row: 2, rows: 3 }, 7);
  assert.deepEqual(menu(), { col: 21, span: 60, row: 2, rows: 3 });
  placeMenu(store, { col: 21, span: 60, row: 2, rows: 6 }, 7);
  assert.deepEqual(menu(), { col: 21, span: 60, row: 2 });
  placeMenu(store, { col: 21, span: 60, row: 9, rows: 4 }, 7);
  assert.deepEqual(menu(), { col: 21, span: 60, row: 7 });
  placeMenu(store, { col: 1, span: 120, row: 1, rows: 7 }, 7);
  assert.equal('menuArea' in store.current[HEADER], false);
  store.undo();
  assert.deepEqual(menu(), { col: 21, span: 60, row: 7 });
  assert.equal(store.dirtyFiles().includes(HEADER), true);
});

test('the menu stands in as a Rows widget (every handle, the tag counts rows), no Auto toggle', () => {
  assert.equal(MENU_ID, 'menu');
  assert.equal(sizeOf(menuWidget()), 'rows');
  assert.match(tagHtml({ col: 21, span: 60, row: 2, rows: 4 }, null, false, true), /data-auto/);
  const tag = tagHtml({ col: 21, span: 60, row: 2, rows: 4 }, null, false, false);
  assert.doesNotMatch(tag, /data-auto|svg/);
  assert.match(tag, /60×4 · 2×21/);
  assert.equal(headerOpen({ target: { kind: 'part', id: 'header' } }), true);
  assert.equal(headerOpen({ target: { kind: 'part', id: 'footer' } }), false);
  assert.equal(headerOpen({ target: { kind: 'page' } }), false);
});

test('shownPlace reads a line counted from the end (the menu down to the header\'s bottom edge)', () => {
  const styles = new Map();
  const grid = { gridTemplateColumns: '8px '.repeat(120).trim(), gridTemplateRows: '8px 8px 8px 8px 8px 8px 8px' };
  const el = {
    style: { getPropertyValue: () => '' },
    parentElement: 'layer',
  };
  styles.set(el, { gridColumnStart: '21', gridColumnEnd: 'span 60', gridRowStart: '2', gridRowEnd: '-1' });
  styles.set('layer', grid);
  const win = { getComputedStyle: (n) => styles.get(n) };
  assert.deepEqual(shownPlace(el, win), { col: 21, span: 60, row: 2, rows: 6 });
  styles.set(el, { gridColumnStart: '1', gridColumnEnd: 'span 120', gridRowStart: '1', gridRowEnd: '-1' });
  assert.deepEqual(shownPlace(el, win), { col: 1, span: 120, row: 1, rows: 7 });
  styles.set(el, { gridColumnStart: '3', gridColumnEnd: 'span 10', gridRowStart: '4', gridRowEnd: 'span 5' });
  assert.deepEqual(shownPlace(el, win), { col: 3, span: 10, row: 4, rows: 5 });
});


test('#144: the header dropdown and phone menu name items by the schema title property', async () => {
  const { parseHTML } = await import('linkedom');
  const schemas = structuredClone(base.schemas);
  schemas.projects = { ...schemas.projects, title: 'name' };
  const projects = base.sources.projects.map(({ title, ...it }) => ({ ...it, name: title }));
  const content = { ...base, schemas, sources: { ...base.sources, projects } };
  const html = String(header({ ...content, routes: buildRoutes(content).routes }));
  const doc = parseHTML(html).document;
  const phoneDoc = parseHTML(
    String(phoneMenu({ ...content, routes: buildRoutes(content).routes })),
  ).document;
  const want = base.sources.projects.map((p) => p.title);
  const dropdown = [...doc.querySelectorAll('#dd-projects .dropdown__row')].map((e) =>
    e.textContent.replace('↗', '').trim(),
  );
  const phone = [...phoneDoc.querySelectorAll('#mm-projects a:not(.mmenu__all)')].map((e) =>
    e.textContent.replace('↗', '').trim(),
  );
  assert.deepEqual(dropdown, want);
  assert.deepEqual(phone, want);
});

const docOf = async (html) => (await import('linkedom')).parseHTML(html).document;

test('#226: the CTA and social icons are header grid items outside the nav; the phone menu keeps both', async () => {
  setEditable(false);
  const cta = { show: true, label: 'Contact', page: 'pag-lyos' };
  const on = await docOf(header(ctxWith({ cta, socialIcons: true })));
  const grid = on.querySelector('[data-header-grid]');
  const kids = [...grid.children].map((e) => e.getAttribute('data-header-item'));
  assert.deepEqual(kids, ['logo', 'menu', 'cta', 'social']);
  assert.equal(on.querySelector('nav [data-header-item="cta"], nav .nav__social'), null);
  const phone = await docOf(phoneMenu(ctxWith({ cta, socialIcons: true })));
  assert.ok(phone.querySelector('.mmenu__cta'));
  assert.ok(phone.querySelectorAll('.mmenu__foot a').length > 0);
  assert.ok(phone.querySelectorAll('.mmenu__nav a').length > 0);

  const off = await docOf(header(ctxWith({ cta: { ...cta, show: false }, socialIcons: false })));
  assert.equal(off.querySelector('[data-header-item="cta"], [data-header-item="social"]'), null);
  assert.equal(off.querySelector('[data-header-grid]'), null, 'nothing split: the old header');
});

test('#226: cta.style picks the button style, primary by default', async () => {
  setEditable(false);
  const cta = { show: true, label: 'Contact' };
  const cls = async (style) =>
    (await docOf(header(ctxWith({ cta: { ...cta, style } })))).querySelector('.nav__cta').className;
  assert.equal(await cls(undefined), 'btn glass nav__cta');
  assert.equal(await cls('secondary'), 'btn glass nav__cta btn--secondary');
  assert.equal(await cls('tertiary'), 'btn glass nav__cta btn--tertiary');
});

test('#226: each header item stores its own area; all four area keys are live', async () => {
  const { areaOf, areaStored, areaStyle } = await import('../../src/render/shell/header-menu.js');
  const { placeHeaderItem } = await import('../../src/editor/overlay/header-menu.js');
  const h = { logoArea: { col: 2 }, menuArea: { col: 30 }, ctaArea: { col: 80 }, socialArea: { col: 100 } };
  assert.deepEqual(['logoArea', 'menuArea', 'ctaArea', 'socialArea'].map((k) => areaOf(h, k)), [
    { col: 2 },
    { col: 30 },
    { col: 80 },
    { col: 100 },
  ]);
  assert.deepEqual(areaStored({ col: 3, span: 10, row: 1, rows: 7 }, 7), { col: 3, span: 10 });
  assert.equal(areaStyle({ col: 3 }), '--c:3');
  const store = createStore();
  store.load({ [HEADER]: { version: 1, menu: [], menuArea: { col: 30 } } });
  placeHeaderItem(store, 'logo', { col: 2, span: 20, row: 1, rows: 7 }, 7);
  placeHeaderItem(store, 'cta', { col: 80, span: 20, row: 2, rows: 3 }, 7);
  placeHeaderItem(store, 'social', { col: 100, span: 21, row: 1, rows: 7 }, 7);
  const saved = store.current[HEADER];
  assert.deepEqual([saved.logoArea, saved.menuArea, saved.ctaArea, saved.socialArea], [
    { col: 2, span: 20 },
    { col: 30 },
    { col: 80, span: 20, row: 2, rows: 3 },
    { col: 100, span: 21 },
  ]);
  const a = { menu: [] };
  for (const k of ['logoArea', 'menuArea', 'ctaArea', 'socialArea'])
    assert.equal(headerKey({ [HEADER]: { ...a, [k]: { col: 5 } } }), headerKey({ [HEADER]: a }), k);
});

test('#226: header.json accepts the new optional areas and cta.style, refuses bad ones, keeps legacy files', () => {
  const check = (more) => checkContent('header.json', { version: 1, menu: [], ...more });
  assert.deepEqual(check({}), []);
  assert.deepEqual(check({ menuArea: { col: 3 }, cta: { show: true } }), []);
  assert.deepEqual(
    check({ logoArea: { col: 1, span: 20 }, ctaArea: { col: 80 }, socialArea: { row: 2 }, cta: { style: 'tertiary' } }),
    [],
  );
  assert.match(check({ logoArea: { col: 0 } })[0], /logoArea\.col/);
  assert.match(check({ socialArea: { rows: 31 } })[0], /socialArea\.rows/);
  assert.match(check({ ctaArea: 'x' })[0], /"ctaArea" must be an object/);
  assert.match(check({ cta: { style: 'ghost' } })[0], /cta\.style must be one of/);
  assert.match(check({ ctaAreaX: {} })[0], /not a header.json key/);
});

test('#226: the Social icons switch and the CTA Style control write header.json', async () => {
  const { cleanup, document, load, loadModule, window } = await import('../helpers/dom.mjs');
  const { SITE } = await import('../../src/render/content/files.js');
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
  store.load({ [HEADER]: { version: 1, menu: [], cta: { show: true } }, [SITE]: { version: 1, social: [] } });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const { Component, mount, flushSync } = await load('content/HeaderPart.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, { target, props: { live, actions: {}, tab: 'content' } });
  flushSync();
  const click = (el) => el.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
  const social = target.querySelector('[role="switch"][aria-label="Show social icons"]');
  const toggle = (el) => {
    el.checked = !el.checked;
    el.dispatchEvent(new window.Event('change', { bubbles: true }));
  };
  assert.ok(social, 'social switch');
  toggle(social);
  flushSync();
  assert.equal(store.get(HEADER, '/socialIcons'), true);
  toggle(social);
  flushSync();
  assert.notEqual(store.get(HEADER, '/socialIcons'), true);
  const tertiary = [...target.querySelectorAll('[role="radio"]')].find((e) => e.textContent.trim() === 'Tertiary');
  assert.ok(tertiary, 'CTA style control');
  click(tertiary);
  flushSync();
  assert.equal(store.get(HEADER, '/cta/style'), 'tertiary');
  await cleanup();
});


test('menu align: kept on start/end, dropped on center, rejected when unknown', () => {
  assert.deepEqual(menuOf({ menuArea: { col: 21, align: 'start' } }), { col: 21, align: 'start' });
  assert.deepEqual(menuOf({ menuArea: { col: 21, align: 'center' } }), { col: 21 });
  assert.deepEqual(menuStored({ col: 21, span: 60, row: 1, rows: 1, align: 'end' }, 1), { col: 21, span: 60, align: 'end' });
  assert.equal(menuStyle({ col: 21, align: 'start' }), '--c:21;--menu-align:flex-start');
  assert.equal(menuStyle({ col: 21, align: 'end' }), '--c:21;--menu-align:flex-end');
  assert.equal(menuStyle({ col: 21 }), '--c:21');
  assert.deepEqual(checkMenu({ menuArea: { align: 'start' } }), []);
  assert.deepEqual(checkMenu({ menuArea: { align: 'center' } }), []);
  assert.equal(checkMenu({ menuArea: { align: 'left' } }).length, 1);
});

test('placeMenu keeps the menu align when the area moves', () => {
  const store = createStore();
  store.load({ [HEADER]: { version: 1, menu: [], menuArea: { col: 21, span: 60, align: 'start' } } });
  placeMenu(store, { col: 11, span: 40, row: 2, rows: 3 }, 7);
  assert.deepEqual(store.current[HEADER].menuArea, { col: 11, span: 40, row: 2, rows: 3, align: 'start' });
});

test('the rendered header menu carries --menu-align only when not centered', () => {
  const navOf = (align) => header(ctxWith({ menuArea: { col: 21, span: 60, align } })).match(/<nav[^>]*data-header-menu[^>]*>/)?.[0] ?? '';
  assert.match(navOf('start'), /--menu-align:flex-start/);
  assert.doesNotMatch(navOf('center'), /--menu-align/);
});
