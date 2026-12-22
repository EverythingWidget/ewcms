import { test } from 'node:test';
import assert from 'node:assert/strict';


test('areas: Header names the menu, logo and button', async () => {
  const { areaOf } = await import('../../src/editor/areas.js');
  assert.equal(areaOf('header').subtitle(), 'The menu, logo and button');
});

test('Header › Style has the role colors picker; picking writes theme.json header, not header.json', async () => {
  const { createStore } = await import('../../src/editor/store.js');
  const { HEADER: H, THEME: T } = await import('../../src/render/content/files.js');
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
  store.load({ [H]: { version: 1, header: [], rows: 7 }, [T]: { version: 1 } });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const { Component, mount, flushSync } = await load('content/HeaderPart.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, { target, props: { live, actions: {}, tab: 'style' } });
  flushSync();
  const listItems = [...target.querySelectorAll('[aria-label="Role colors"] [role="radio"]')];
  assert.equal(listItems.length, 5, 'the 5 role colors');
  listItems[1].dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
  flushSync();
  assert.equal(store.get(T, '/header/roleColorsName'), 'light');
  assert.equal(store.get(H, '/roleColorsName'), undefined);
  await cleanup();
});
