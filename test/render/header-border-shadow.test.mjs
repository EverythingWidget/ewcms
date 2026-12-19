import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { header } from '../../src/render/shell/header.js';
import { checkContent } from '../../src/render/check/validate.js';
import { HEADER, THEME } from '../../src/render/content/files.js';
import {
  HEADER_BORDERS,
  HEADER_BORDER_COLORS,
  HEADER_SHADOWS,
  headerLookOf,
} from '../../src/render/theme/header-look.js';
import { applyHeaderSurface } from '../../src/editor/theme-vars.js';
import { headerKey } from '../../src/editor/lib/needs-reload.js';

const baseCtx = (headerLook = {}, extraHeader = {}) => ({
  site: { name: 'Demo', social: [] },
  header: headerLookOf({ version: 1, header: headerLook }, { version: 1, header: [], ...extraHeader }),
  routes: [],
  strings: { header: { main: 'Main', menu: 'Menu', close: 'Close', phone: 'Menu' } },
});

const headerEl = (html) => parseHTML(html).document.querySelector('header');

test('a header with no border or shadow renders neither', () => {
  const el = headerEl(header(baseCtx()));
  assert.equal(el.getAttribute('data-border'), null);
  assert.equal(el.getAttribute('data-border-color'), null);
  assert.equal(el.getAttribute('data-shadow'), null);
});

test('valid border, borderColor and shadow pass check and render on <header>', () => {
  for (const border of HEADER_BORDERS) {
    assert.deepEqual(checkContent(THEME, { version: 1, header: { border } }), []);
  }
  for (const borderColor of HEADER_BORDER_COLORS) {
    assert.deepEqual(checkContent(THEME, { version: 1, header: { borderColor } }), []);
  }
  for (const shadow of HEADER_SHADOWS) {
    assert.deepEqual(checkContent(THEME, { version: 1, header: { shadow } }), []);
  }

  for (const extra of [{}, { socialIcons: true }]) {
    const plain = headerEl(header(baseCtx({ border: 'none', borderColor: 'accent', shadow: 'none' }, extra)));
    assert.equal(plain.getAttribute('data-border'), null);
    assert.equal(plain.getAttribute('data-border-color'), null);
    assert.equal(plain.getAttribute('data-shadow'), null);

    const lineBorder = headerEl(header(baseCtx({ border: 'thin', borderColor: 'line' }, extra)));
    assert.equal(lineBorder.getAttribute('data-border'), 'thin');
    assert.equal(lineBorder.getAttribute('data-border-color'), null);

    const styled = headerEl(
      header(baseCtx({ border: 'thick', borderColor: 'accent', shadow: 'medium' }, extra)),
    );
    assert.equal(styled.getAttribute('data-border'), 'thick');
    assert.equal(styled.getAttribute('data-border-color'), 'accent');
    assert.equal(styled.getAttribute('data-shadow'), 'medium');
  }
});

test('unknown border, borderColor and shadow values fail check', () => {
  for (const bad of ['heavy', 4, true, '']) {
    assert.ok(
      checkContent(THEME, { version: 1, header: { border: bad } }).some((p) =>
        p.includes('"border"'),
      ),
    );
  }
  for (const bad of ['navy', 'primary', 1, null]) {
    assert.ok(
      checkContent(THEME, { version: 1, header: { borderColor: bad } }).some((p) =>
        p.includes('"borderColor"'),
      ),
    );
  }
  for (const bad of ['strong', 'hard', false, 2]) {
    assert.ok(
      checkContent(THEME, { version: 1, header: { shadow: bad } }).some((p) =>
        p.includes('"shadow"'),
      ),
    );
  }
});

test('applyHeaderSurface updates <header> in place and headerKey treats surface keys as live', () => {
  const base = { header: [{ label: 'Home' }] };
  assert.equal(
    headerKey({ [HEADER]: { ...base, border: 'thick', borderColor: 'text', shadow: 'soft' } }),
    headerKey({ [HEADER]: base }),
  );

  const { document } = parseHTML('<header data-header></header>');
  const el = document.querySelector('[data-header]');
  applyHeaderSurface(document, { border: 'medium', borderColor: 'text', shadow: 'soft' });
  assert.equal(el.getAttribute('data-border'), 'medium');
  assert.equal(el.getAttribute('data-border-color'), 'text');
  assert.equal(el.getAttribute('data-shadow'), 'soft');

  applyHeaderSurface(document, { border: 'thin', borderColor: 'line', shadow: 'none' });
  assert.equal(el.getAttribute('data-border'), 'thin');
  assert.equal(el.getAttribute('data-border-color'), null);
  assert.equal(el.getAttribute('data-shadow'), null);

  applyHeaderSurface(document, {});
  assert.equal(el.getAttribute('data-border'), null);
  assert.equal(el.getAttribute('data-border-color'), null);
  assert.equal(el.getAttribute('data-shadow'), null);
});

test('Header › Style edits border, borderColor and shadow in theme.json and omits defaults', async () => {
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

  assert.equal(
    target.querySelector('[role="radiogroup"][aria-label="Border color"]'),
    null,
    'Border color is hidden while Border is None',
  );

  clickOption('Border', 'Thick');
  assert.equal(store.get(THEME, '/header/border'), 'thick');
  assert.ok(
    target.querySelector('[role="radiogroup"][aria-label="Border color"]'),
    'Border color appears once Border is not None',
  );

  clickOption('Border color', 'Accent');
  assert.equal(store.get(THEME, '/header/borderColor'), 'accent');

  clickOption('Border color', 'Line');
  assert.equal(store.get(THEME, '/header/borderColor'), undefined);

  clickOption('Shadow', 'Soft');
  assert.equal(store.get(THEME, '/header/shadow'), 'soft');

  clickOption('Shadow', 'None');
  assert.equal(store.get(THEME, '/header/shadow'), undefined);

  clickOption('Border', 'None');
  assert.equal(store.get(THEME, '/header/border'), undefined);
  assert.equal(target.querySelector('[role="radiogroup"][aria-label="Border color"]'), null);

  await cleanup();
});
