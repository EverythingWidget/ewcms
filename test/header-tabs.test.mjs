// Header (Pages › Header): Menu and Elements tabs (the menu tree: header-menu-tree.test.mjs);
// Elements holds Title, Logo, CTA and Labels as collapsible cards.
import { test } from 'node:test';
import assert from 'node:assert/strict';


test('areas: Header names the menu, logo and button', async () => {
  const { areaOf } = await import('../src/editor/areas.js');
  assert.equal(areaOf('header').subtitle(), 'The menu, logo and button');
});

test('Header › Style has the role colors picker; picking writes header.json, not theme.json', async () => {
  const { createStore } = await import('../src/editor/store.js');
  const { HEADER: H, THEME: T } = await import('../src/render/files.js');
  const { cleanup, document, load, loadModule, window } = await import('./helpers/dom.mjs');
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
  store.load({ [H]: { version: 1, header: [], rows: 7 }, [T]: { version: 1 } });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const { Component, mount, flushSync } = await load('content/HeaderPart.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, { target, props: { live, actions: {}, tab: 'style' } });
  flushSync();
  const rows = [...target.querySelectorAll('[role="radio"]')];
  assert.equal(rows.length, 5, 'the 5 role colors');
  rows[1].dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
  flushSync();
  assert.equal(store.get(H, '/roleColorsName'), 'light');
  assert.equal(store.get(T, '/roleColorsName'), undefined);
  await cleanup();
});
