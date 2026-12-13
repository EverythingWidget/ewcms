// Sections (page and footer), the header and the phone menu pick a role colors (colour plan
// step 2): class rc-<name>, validated; a section that picks one paints its background edge to edge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent } from '../src/cli/content.mjs';
import { buildRoutes } from '../src/render/routes.js';
import { renderSections, sectionClass } from '../src/render/layout/index.js';
import { header, phoneMenu } from '../src/render/shell/header.js';
import { footer } from '../src/render/shell/footer.js';
import { checkContent } from '../src/render/validate.js';
import { ROLE_COLORS, ROLE_COLORS_NAMES } from '../src/render/colors.js';
import { warnings } from '../scripts/test-layout.mjs';
import { SITE_A } from './fixtures/index.mjs';
import { createStore } from '../src/editor/store.js';
import { HEADER, THEME } from '../src/render/files.js';
import { cleanup, document, load, loadModule, window } from './helpers/dom.mjs';

const base = loadContent(SITE_A);
const ctxWith = (more) => {
  const content = { ...base, ...more };
  return { ...content, routes: buildRoutes(content).routes, curtains: {} };
};
const page = (section) => ({ version: 1, kind: 'page', id: 'pag-ctpk', sections: [{ id: 'sec-ctpk', widgets: [], ...section }] });

test('a section\'s roleColorsName is its class rc-<name>; none or an unknown one: no class', () => {
  for (const name of ROLE_COLORS_NAMES) assert.equal(sectionClass({ roleColorsName: name }), `sec rc-${name}`);
  assert.equal(sectionClass({ width: 'full', roleColorsName: 'dark' }), 'sec sec--full rc-dark');
  assert.equal(sectionClass({}), 'sec');
  assert.equal(sectionClass({ roleColorsName: 'blue' }), 'sec');
  const ctx = ctxWith({});
  const route = ctx.routes[0];
  const [html] = warnings(() =>
    renderSections(ctx, route, 'pages/pag-xpage.json', [{ id: 'sec-ctp1', roleColorsName: 'light', widgets: [] }]),
  );
  assert.match(html, /<section class="sec rc-light"/);
});

test('validated: a section (page or footer) and header.json name a known role colors', () => {
  assert.deepEqual(checkContent('pages/pag-xpage.json', page({ roleColorsName: 'accent' })), []);
  assert.deepEqual(checkContent('pages/pag-xpage.json', page({ roleColorsName: 'blue' })), [
    'section 1: "roleColorsName" must be one of the role colors: "lightest", "light", "accent", "dark", "darkest", not "blue"',
  ]);
  assert.match(
    checkContent('footer.json', { version: 1, kind: 'footer', sections: [{ id: 'sec-ctf1', roleColorsName: 'x', widgets: [] }] }).join('\n'),
    /"roleColorsName" must be one of the role colors/,
  );
  assert.deepEqual(checkContent('header.json', { ...base.header, roleColorsName: 'darkest' }), []);
  assert.deepEqual(checkContent('header.json', { ...base.header, roleColorsName: 'Dark' }), [
    '"roleColorsName" must be one of the role colors: "lightest", "light", "accent", "dark", "darkest", not "Dark"',
  ]);
});

test('the header and the phone menu carry header.json\'s role colors; left out, the site\'s (none)', () => {
  const on = ctxWith({ header: { ...base.header, roleColorsName: 'dark' } });
  assert.match(header(on), /<header class="header rc-dark" data-header>/);
  assert.match(phoneMenu(on), /<div class="mmenu rc-dark" id="phone-menu"/);
  const off = ctxWith({});
  assert.match(header(off), /<header class="header" data-header>/);
  assert.match(phoneMenu(off), /<div class="mmenu" id="phone-menu"/);
});

test('footer sections pick one like page sections', () => {
  const ctx = ctxWith({ footer: { version: 1, kind: 'footer', sections: [{ id: 'sec-ctf2', roleColorsName: 'lightest', widgets: [] }] } });
  const [html] = warnings(() => footer(ctx, ctx.routes[0]));
  assert.match(html, /<section class="sec rc-lightest"/);
});

// ---------------------------------------------------------------- the picker (editor)
// The Header's role colors picker: all 5 roles as radio rows, each with its badge; unset shows
// the site's row; picking writes header.json (never theme.json).
const mountPicker = async ({ header = {}, theme = {} } = {}) => {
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
  store.load({ [HEADER]: { version: 1, header: [], ...header }, [THEME]: { version: 1, ...theme } });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const { Component, mount, flushSync } = await load('fields/RoleColorsPicker.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, {
    target,
    props: { live, file: HEADER, ptr: '/roleColorsName', fallback: 'accent', follow: 'site', label: 'Role colors' },
  });
  flushSync();
  const rows = () => [...target.querySelectorAll('[role="radio"]')];
  const picked = () => rows().filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent.trim());
  const press = (row, key) => {
    const e = new window.Event('keydown', { bubbles: true, cancelable: true });
    e.key = key;
    row.dispatchEvent(e);
    flushSync();
  };
  const click = (el) => {
    el.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
    flushSync();
  };
  return { target, store, rows, picked, press, click, flushSync };
};

test('picker: all 5 roles are listed, each with its badge', async () => {
  const m = await mountPicker();
  assert.equal(m.rows().length, 5);
  for (const [i, [, label]] of ROLE_COLORS.entries()) {
    assert.match(m.rows()[i].textContent, new RegExp(label));
    assert.match(m.rows()[i].textContent, /Aa/, label + ' has its badge');
  }
});

test('picker: unset shows the site\'s row as "the site\'s"; picking writes header.json, not theme.json', async () => {
  const m = await mountPicker();
  assert.equal(m.picked().length, 1);
  assert.match(m.picked()[0], /Accent/);
  assert.match(m.picked()[0], /the site's/);
  m.click(m.rows()[4]);
  assert.equal(m.store.get(HEADER, '/roleColorsName'), 'darkest');
  assert.equal(m.store.get(THEME, '/roleColorsName'), undefined);
  assert.match(m.picked()[0], /Darkest/);
});

test("picker: the site's row picked while unset is an explicit pick; reset goes back to unset", async () => {
  const m = await mountPicker();
  m.click(m.rows()[2]);
  assert.equal(m.store.get(HEADER, '/roleColorsName'), 'accent');
  const reset = m.target.querySelector('[title="Use the site\'s"], [aria-label$="Use the site\'s"]');
  assert.ok(reset, 'a reset arrow once picked');
  m.click(reset);
  assert.equal(m.store.get(HEADER, '/roleColorsName'), undefined);
});

test('picker: arrow keys, Home and End move the pick', async () => {
  const m = await mountPicker({ header: { roleColorsName: 'light' } });
  m.press(m.rows()[1], 'ArrowDown');
  assert.equal(m.store.get(HEADER, '/roleColorsName'), 'accent');
  m.press(m.rows()[2], 'ArrowUp');
  m.press(m.rows()[1], 'ArrowUp');
  assert.equal(m.store.get(HEADER, '/roleColorsName'), 'lightest');
  m.press(m.rows()[0], 'End');
  assert.equal(m.store.get(HEADER, '/roleColorsName'), 'darkest');
  m.press(m.rows()[4], 'Home');
  assert.equal(m.store.get(HEADER, '/roleColorsName'), 'lightest');
});

test.after(cleanup);
