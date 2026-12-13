// #144: the gear on a single selected widget says "Widget settings" on hover (it opens the widget
// pop-up); the section's own gear keeps "Section settings". The real toolbar mounted (linkedom).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/editor/store.js';
import { cleanup, document, load, loadModule } from './helpers/dom.mjs';

const F = 'pages/pag-t144.json';
let mount;
let unmount;
let flushSync;
let ui;
let SectionToolbar;

before(async () => {
  globalThis.matchMedia ??= () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  ({ ui } = await loadModule('ui.svelte.js'));
  ({
    Component: SectionToolbar,
    mount,
    unmount,
    flushSync,
  } = await load('sections/SectionToolbar.svelte'));
});

after(async () => {
  await cleanup();
});

test('#144: the widget gear\'s title says "Widget settings"', () => {
  const store = createStore();
  store.load({
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-t144',
      sections: [{ id: 'sec-t144', widgets: [{ id: 'wdg-t144', type: 'text' }] }],
    },
  });
  const live = {
    store,
    current: (f) => store.current[f],
    get: (f, p) => store.get(f, p),
    changed: () => false,
  };
  ui.selSection = 'sec-t144';
  ui.widget = 'wdg-t144';
  ui.multi = [];
  ui.selSections = [];
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(SectionToolbar, { target, props: { live, file: F } });
  flushSync();
  const titles = [...target.querySelectorAll('[title]')].map((e) => e.getAttribute('title'));
  unmount(app);
  target.remove();
  assert.ok(
    titles.some((t) => t.startsWith('Widget settings')),
    titles.join(' | '),
  );
  assert.ok(!titles.includes('Section settings (or double-click it)'), titles.join(' | '));
});
