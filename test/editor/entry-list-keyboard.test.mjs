import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../src/editor/store.js';
import { routed } from '../helpers/routed.mjs';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';

after(cleanup);

function stubWindow() {
  Object.assign(globalThis, {
    innerWidth: 1280,
    innerHeight: 844,
    matchMedia: () => ({ matches: true }),
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    CSS: { escape: (s) => s },
  });
}

async function liveSite() {
  stubWindow();
  const store = createStore();
  store.load(
    routed({
      home: {
        version: 1,
        kind: 'page',
        id: 'pag-home',
        meta: { title: 'Home', description: 'x' },
        sections: [],
      },
      'site.json': { languages: ['en'] },
    }),
  );
  const { createLive } = await loadModule('state/live.svelte.js');
  return createLive(store);
}

function mounted(mod, props) {
  const target = document.createElement('div');
  document.body.append(target);
  mod.mount(mod.Component, { target, props });
  mod.flushSync();
  return target;
}

function pressDown(el) {
  el.dispatchEvent(Object.assign(new window.Event('keydown', { bubbles: true }), { key: 'ArrowDown' }));
}

test('area list entries open their area on click and move focus with the arrow keys', async () => {
  const live = await liveSite();
  const opened = [];
  const actions = { setPanel: (id) => opened.push(id), openPage() {}, pagesOp: async () => ({}) };
  const area = await load('shell/AreaList.svelte');
  const target = mounted(area, { live, actions });
  const mains = [...target.querySelectorAll('.area-list [data-area]')];
  assert.ok(mains.length > 1);
  const ready = mains.find((b) => !b.disabled);
  ready.click();
  assert.ok(opened.length > 0);
  const [first, second] = mains[0].closest('ul').querySelectorAll('[data-area]');
  first.focus();
  pressDown(first);
  assert.equal(document.activeElement, second);
});

test('custom code locations open on click inside their data-custom-code-location item', async () => {
  const live = await liveSite();
  const { ui } = await loadModule('state/ui.svelte.js');
  const custom = await load('site-settings/CustomCode.svelte');
  const target = mounted(custom, { live, hint: 'Custom' });
  const items = [...target.querySelectorAll('[data-custom-code-location]')];
  assert.ok(items.length > 1);
  const button = items[0].querySelector('button');
  button.click();
  custom.flushSync();
  assert.ok(ui.customCode?.codeLocation);
  const next = items[1].querySelector('button');
  button.focus();
  pressDown(button);
  assert.equal(document.activeElement, next);
});
