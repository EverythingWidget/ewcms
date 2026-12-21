import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule } from '../helpers/dom.mjs';
import { createStore } from '../../src/editor/store.js';

let mount;
let unmount;
let flushSync;
let WidgetSource;
let ListLead;
let createLive;
let contentGroups;

before(async () => {
  globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.assign(globalThis, { innerWidth: 1440, innerHeight: 900 });
  globalThis.CSS ??= { escape: (v) => String(v) };
  ({ Component: WidgetSource, mount, unmount, flushSync } = await load('widgets/WidgetSource.svelte'));
  ({ Component: ListLead } = await load('widgets/ListLead.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
  ({ contentGroups } = await loadModule('fields/content-groups.js'));
  await loadModule('ui.svelte.js');
});
after(cleanup);

const F = 'pages/pag-home.json';
const BASE = '/sections/0/widgets/0';
const bridge = { doc: null, editFields: () => [] };

function mountSource(Component, type, list) {
  const store = createStore();
  store.load({
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-t283',
      sections: [{ id: 'sec-t283', widgets: [{ id: 'wid-t283', type, title: 'Hello' }] }],
    },
    'animations.json': { version: 1, animations: {}, targets: {} },
  });
  const live = createLive(store);
  const g = contentGroups(store, bridge, { kind: 'page', file: F }).find((x) => x.id === 'wid-t283');
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, {
    target,
    props: { g, live, base: BASE, list, shown: null, sourceIds: [], onsource() {} },
  });
  flushSync();
  return {
    target,
    done: () => {
      unmount(app);
      target.remove();
    },
  };
}

const labels = (target) =>
  [...target.querySelectorAll('.widget-source .segmented-control__btn')].map((b) => b.textContent.trim());

function sourceInfo(target) {
  const field = [...target.querySelectorAll('.widget-source .field')].find((f) =>
    f.querySelector('.info-help'),
  );
  assert.ok(field, 'Source field has an info button');
  const button = field.querySelector('.info-help');
  assert.equal(button.getAttribute('aria-label'), 'About Source');
  button.click();
  flushSync();
  const body = document.querySelector('.info-help__body');
  assert.ok(body, 'info popover opens');
  const text = body.textContent;
  button.click();
  flushSync();
  return text;
}

test('single widget shows From URL, Item and Manual with the explanation inside the info button', () => {
  const { target, done } = mountSource(WidgetSource, 'hero', false);
  assert.deepEqual(labels(target), ['From URL', 'Item', 'Manual']);
  const info = sourceInfo(target);
  assert.match(info, /Manual/);
  assert.doesNotMatch(info, /None/);
  assert.doesNotMatch(target.querySelector('.widget-source').textContent, /where this widget can take/);
  done();
});

test('list widget keeps None and ListLead puts its tip inside the info button', () => {
  const { target, done } = mountSource(ListLead, 'list', true);
  assert.deepEqual(labels(target), ['From URL', 'A source', 'None']);
  assert.doesNotMatch(target.querySelector('.widget-source').textContent, /where the List gets its items/);
  assert.match(sourceInfo(target), /None/);
  done();
});
