// Issue #21: the header's menu as a widget-like item. header.json "menu" { col, span, row, rows? }
// is its area on the header's own grid layer: selected, moved and resized in the editor with the
// widgets' handles and tag (overlay.js), the items centred on both axes, no popup. A site
// without "menu" renders as it always did.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as sass from 'sass';
import { loadContent } from '../src/cli/content.mjs';
import { buildRoutes } from '../src/render/routes.js';
import { header } from '../src/render/shell/header.js';
import { setEditable } from '../src/render/helpers.js';
import { checkContent } from '../src/render/validate.js';
import {
  MENU_DEFAULT,
  checkMenu,
  menuOf,
  menuStored,
  menuStyle,
} from '../src/render/header-menu.js';
import { HEADER } from '../src/render/files.js';
import { createStore } from '../src/editor/store.js';
import { MENU_ID, headerOpen, menuWidget, placeMenu } from '../src/editor/header-menu.js';
import { applyHeaderMenu } from '../src/editor/theme-vars.js';
import { headerKey, needsReload } from '../src/editor/lib/needs-reload.js';
import { shownPlace, tagHtml } from '../src/editor/widget-tag.js';
import { sizeOf } from '../src/render/layout/index.js';
import { SITE_A } from './fixtures/index.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const base = loadContent(SITE_A);
const ctxWith = (patch) => {
  const content = { ...base, header: { ...base.header, ...patch } };
  return { ...content, routes: buildRoutes(content).routes };
};

// ---------------------------------------------------------------- the stored area
test('menuOf: valid keys only; the span kept inside the grid; none set: null', () => {
  assert.equal(menuOf({}), null);
  assert.equal(menuOf({ menu: 'x' }), null);
  assert.equal(menuOf({ menu: {} }), null);
  assert.deepEqual(menuOf({ menu: { col: 21, span: 60, row: 2, rows: 4 } }), {
    col: 21,
    span: 60,
    row: 2,
    rows: 4,
  });
  assert.deepEqual(menuOf({ menu: { col: 0, span: 1.5, row: -1, rows: 'a', extra: 1 } }), null);
  assert.deepEqual(menuOf({ menu: { col: 100, span: 60 } }), { col: 100, span: 21 });
});

test('menuStored: defaults are left out; nothing left: undefined (the menu fills the header)', () => {
  assert.deepEqual(MENU_DEFAULT, { col: 1, span: 120, row: 1 });
  const full = { col: 1, span: 120, row: 1, rows: 7 };
  assert.equal(menuStored(full, 7), undefined); // down to the header's bottom edge: rows left out
  assert.deepEqual(menuStored(full, 0), { rows: 7 }); // the header's rows unknown: kept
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
  // kept inside the grid
  assert.deepEqual(menuStored({ col: 110, span: 60, row: 1, rows: 7 }, 7), { col: 110, span: 11 });
});

test('menuStyle: the area as the nav\'s variables (--re: the row after its last)', () => {
  assert.equal(menuStyle(null), '');
  assert.equal(menuStyle({ col: 21, span: 60 }), '--c:21;--s:60');
  assert.equal(menuStyle({ col: 21, span: 60, row: 2, rows: 4 }), '--c:21;--s:60;--r:2;--re:6');
  assert.equal(menuStyle({ rows: 3 }), '--re:4');
});

test('header.json validation: menu is an area of whole numbers inside the grid', () => {
  const problems = (menu) => checkContent('header.json', { version: 1, header: [], menu });
  assert.deepEqual(problems(undefined), []);
  assert.deepEqual(problems({}), []);
  assert.deepEqual(problems({ col: 21, span: 60, row: 2, rows: 4 }), []);
  assert.match(problems('x')[0], /"menu" must be an object/);
  assert.match(problems({ col: 0 })[0], /menu\.col must be a whole number from 1 to 120/);
  assert.match(problems({ span: 121 })[0], /menu\.span/);
  assert.match(problems({ row: 1.5 })[0], /menu\.row/);
  assert.match(problems({ rows: 31 })[0], /menu\.rows must be a whole number from 1 to 30/);
  assert.match(problems({ width: 3 })[0], /unknown key "width"/);
  assert.match(problems({ col: 100, span: 60 })[0], /reach past column 120/);
  assert.deepEqual(checkMenu({ header: [] }), []);
});

// ---------------------------------------------------------------- the markup
test('a published page without "menu" renders the header as it always did', () => {
  setEditable(false);
  const html = header(ctxWith({ menu: undefined }));
  assert.doesNotMatch(html, /header__grid|data-header-menu|style="--c/);
  // the logo, the nav, the right side: the header's own three grid children, in order
  assert.match(
    html,
    /<a class="header__logo"[^>]*>[^]*?<\/a>\s*<nav class="nav" aria-label="[^"]*">[^]*<\/nav>\s*<div class="header__right">/,
  );
});

test('with "menu" the nav is an item of the header grid layer, its area on it', () => {
  setEditable(false);
  const html = header(ctxWith({ menu: { col: 21, span: 60, row: 2, rows: 3 } }));
  assert.match(
    html,
    /<a class="header__logo"[^>]*>[^]*?<\/a>\s*<div class="header__grid" data-header-grid>\s*<nav class="nav" data-header-menu style="--c:21;--s:60;--r:2;--re:5" aria-label="[^"]*">[^]*<\/nav>\s*<\/div>\s*<div class="header__right">/,
  );
  // a menu that sets nothing valid is no menu
  assert.doesNotMatch(header(ctxWith({ menu: { col: 0 } })), /header__grid/);
});

test('the editor always has the layer (the menu is arranged on it), unplaced as the full header', () => {
  setEditable(true);
  try {
    const html = header(ctxWith({ menu: undefined }));
    assert.match(html, /<div class="header__grid" data-header-grid>\s*<nav class="nav" data-header-menu aria-label=/);
    assert.doesNotMatch(html, /data-header-menu style=/);
  } finally {
    setEditable(false);
  }
});

// ---------------------------------------------------------------- the style
const chrome = (() => {
  const tokens = read('src/client/styles/_tokens.scss');
  void tokens;
  return sass.compileString(read('src/client/styles/_chrome.scss'), {
    importers: [
      {
        findFileUrl: (u) =>
          u === 'tokens' ? new URL('../src/client/styles/_tokens.scss', import.meta.url) : null,
      },
    ],
  }).css;
})();
const ruleOf = (selector, css = chrome) =>
  [...css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)]
    .filter((m) => m[1].split(',').some((s) => s.trim() === selector))
    .map((m) => m[2])
    .join('\n');

test('the layer is the contained grid over the header; the nav takes its area, items centred', () => {
  const layer = ruleOf('.header__grid');
  assert.match(layer, /position: absolute/);
  assert.match(layer, /inset: 0/);
  assert.match(layer, /grid-template-columns: repeat\(var\(--cols\), var\(--grid-row\)\)/);
  assert.match(layer, /grid-template-rows: repeat\(auto-fill, var\(--grid-row\)\)/);
  assert.match(layer, /place-content: center/);
  assert.match(layer, /pointer-events: none/); // the logo and the right side stay clickable under it
  const nav = ruleOf('.header__grid > .nav');
  assert.match(nav, /grid-column: var\(--c, 1\) ?\/ ?span var\(--s, var\(--cols\)\)/);
  assert.match(nav, /grid-row: var\(--r, 1\) ?\/ ?var\(--re, -1\)/);
  assert.match(nav, /display: flex/);
  assert.match(nav, /align-items: center/);
  assert.match(nav, /justify-content: center/);
  assert.match(ruleOf('.header__grid .nav__pill'), /pointer-events: auto/);
  // the right side keeps its column next to the layer; the phone has no nav
  assert.match(ruleOf('.header__grid ~ .header__right'), /grid-column: (3|2)/);
  assert.match(chrome, /@media \(max-width: 900px\) \{[^@]*\.header__grid > \.nav \{\s*display: none/);
});

test('guard: the layer uses the grid\'s tokens and a real opacity nowhere', () => {
  const rules = ['.header__grid', '.header__grid > .nav', '.header__grid .nav__pill'].map((s) =>
    ruleOf(s),
  );
  for (const r of rules) assert.doesNotMatch(r, /opacity/);
  const scss = read('src/client/styles/_chrome.scss');
  const block = scss.slice(scss.indexOf('&__grid {'), scss.indexOf('&__grid ~ &__right'));
  assert.doesNotMatch(block, /\bopacity\b|#[0-9a-f]{3,6}\b|\d+px/); // tokens and the grid only
});

// ---------------------------------------------------------------- in place, no reload
test('where the menu sits is put on the preview as typed: no reload', () => {
  const a = { header: [{ label: 'A' }], rows: 7 };
  const files = (h) => ({ [HEADER]: h });
  assert.equal(headerKey(files({ ...a, menu: { col: 5 } })), headerKey(files(a)));
  assert.equal(headerKey(files({ ...a, rows: 9, menu: { col: 5 } })), headerKey(files(a)));
  assert.notEqual(headerKey(files({ ...a, header: [] })), headerKey(files(a)));
  assert.equal(needsReload([HEADER], { header: headerKey(files(a)) !== headerKey(files(a)) }), false);
});

test('applyHeaderMenu: the nav\'s style is the stored area; a drag\'s leftovers go', () => {
  const nav = { style: { cssText: '--c: 3; --s: 9; --fr: 2; --frs: 4; --re: 6' } };
  const doc = { querySelector: (q) => (q === '[data-header-menu]' ? nav : null) };
  applyHeaderMenu(doc, { menu: { col: 21, span: 60 } });
  assert.equal(nav.style.cssText, '--c:21;--s:60');
  applyHeaderMenu(doc, {});
  assert.equal(nav.style.cssText, '');
  applyHeaderMenu({ querySelector: () => null }, { menu: { col: 2 } }); // no nav yet: nothing
  applyHeaderMenu(null, {});
});

// ---------------------------------------------------------------- the editor
test('placeMenu: one undo step, the defaults left out, the menu kept in the header', () => {
  const store = createStore();
  store.load({ [HEADER]: { version: 1, header: [] } });
  const menu = () => store.current[HEADER].menu;
  placeMenu(store, { col: 21, span: 60, row: 2, rows: 3 }, 7);
  assert.deepEqual(menu(), { col: 21, span: 60, row: 2, rows: 3 });
  // reaching the last row: rows left out (down to the bottom edge)
  placeMenu(store, { col: 21, span: 60, row: 2, rows: 6 }, 7);
  assert.deepEqual(menu(), { col: 21, span: 60, row: 2 });
  // past the header: kept inside it
  placeMenu(store, { col: 21, span: 60, row: 9, rows: 4 }, 7);
  assert.deepEqual(menu(), { col: 21, span: 60, row: 7 });
  // the whole header again: no menu key at all
  placeMenu(store, { col: 1, span: 120, row: 1, rows: 7 }, 7);
  assert.equal('menu' in store.current[HEADER], false);
  // undo: the step before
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
  // an ordinary widget's area (no grid to ask: a line counted from the start) is as it was
  styles.set(el, { gridColumnStart: '3', gridColumnEnd: 'span 10', gridRowStart: '4', gridRowEnd: 'span 5' });
  assert.deepEqual(shownPlace(el, win), { col: 3, span: 10, row: 4, rows: 5 });
});

// ---------------------------------------------------------------- guards: one copy of each
const editorFiles = (dir = 'src/editor/') =>
  readdirSync(new URL(`../${dir}`, import.meta.url), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? editorFiles(`${dir}${e.name}/`)
      : /\.(js|svelte)$/.test(e.name)
        ? [[`${dir}${e.name}`, read(`${dir}${e.name}`)]]
        : [],
  );

test('guard: the menu is arranged by the widgets\' own overlay, not a copy of it', () => {
  const files = editorFiles();
  // the handles, the size tag and the grid cells exist once, in the overlay
  assert.deepEqual(
    files.filter(([, s]) => /class="handle"|data-h=|\.handle\b/.test(s)).map(([f]) => f).sort(),
    ['src/editor/overlay.js'],
  );
  assert.deepEqual(
    files.filter(([, s]) => /tagHtml\(/.test(s)).map(([f]) => f).sort(),
    ['src/editor/overlay.js', 'src/editor/widget-tag.js'],
  );
  // the drag, the snapping and the grid lines are the widgets': the menu has no gesture of its own
  assert.deepEqual(
    files.filter(([, s]) => /import \{[^}]*\b(nearest|linesOf)\b[^}]*\} from '[^']*geometry/.test(s)).map(([f]) => f).sort(),
    ['src/editor/overlay-drag.js', 'src/editor/overlay-rows.js', 'src/editor/overlay-select.js'],
  );
  // what knows the menu's element: the overlay's scope, its module, the in-place apply
  const names = files.filter(([, s]) => /data-header-menu|data-header-grid/.test(s)).map(([f]) => f).sort();
  assert.deepEqual(names, [
    'src/editor/header-menu.js',
    'src/editor/overlay.js',
    'src/editor/theme-vars.js',
  ]);
  // the area's variables are written by one place on the page (the style), one in the drag
  assert.deepEqual(
    files.filter(([, s]) => /['"`]--re['"`:]/.test(s)).map(([f]) => f),
    ['src/editor/overlay-drag.js'],
  );
});

test('guard: header.json menu is written by placeMenu only, and never as its own keys elsewhere', () => {
  const writers = editorFiles()
    .filter(([, s]) => /HEADER, ['"`]\/menu['"`]/.test(s))
    .map(([f]) => f);
  assert.deepEqual(writers, ['src/editor/header-menu.js']);
  // one definition of the area's keys and defaults
  const defs = [...readdirSync(new URL('../src/render/', import.meta.url))]
    .filter((f) => f.endsWith('.js'))
    .filter((f) => /MENU_AREA_KEYS\s*=/.test(read(`src/render/${f}`)));
  assert.deepEqual(defs, ['header-menu.js']);
});

test('the header\'s menu never opens a pop-up', () => {
  const main = read('src/editor/main.js');
  assert.match(main, /if \(id !== MENU_ID\) openPopup\(\);/);
  assert.match(main, /if \(id === MENU_ID\) return void \(!phone && placeMenu\(/);
});
