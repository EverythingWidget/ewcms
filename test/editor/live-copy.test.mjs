import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../src/editor/store.js';

const { createLive } = await import('../../src/editor/svelte/state/live.svelte.js');

const { watch: watchWith } = await import('../fixtures/live-reads.svelte.js');
const { flushSync: flush } = await import(
  new URL('src/index-client.js', import.meta.resolve('svelte/package.json')).href
);
const watch = (store, read) => watchWith(store, read, flush);

const FILE = 'en/pages/pag-home.json';
const BASE = '/sections/0/widgets/0';
const page = () => ({
  sections: [{ id: 'sec-1', widgets: [{ id: 'wdg-1', type: 'list', config: { columns: '3' } }] }],
});
const storeWith = () => {
  const store = createStore();
  store.load({ [FILE]: page() });
  return store;
};
const setColumns = (store, v) =>
  store.set(FILE, `${BASE}/config/columns`, v, { source: 'panel', structure: true });

test('a List widget read with live.copy: its Columns field shows the new value, and the undone one', () => {
  const store = storeWith();
  const w = watch(store, (live) => live.copy(FILE, BASE));
  assert.equal(w.columns(), '3');
  setColumns(store, '5');
  assert.equal(w.columns(), '5');
  store.undo();
  assert.equal(w.columns(), '3');
  store.redo();
  assert.equal(w.columns(), '5');
  w.stop();
});

test('why: the store edits in place, so live.get gives the same object and nothing re-runs', () => {
  const store = storeWith();
  const before = store.get(FILE, BASE);
  setColumns(store, '5');
  assert.equal(store.get(FILE, BASE), before);
  const w = watch(store, (live) => live.get(FILE, BASE));
  setColumns(store, '2');
  assert.equal(w.columns(), '5');
  w.stop();
});

test('live.copy: a copy, new per change, not the store`s own', () => {
  const store = storeWith();
  const w = watch(store, (live) => {
    const a = live.copy(FILE, BASE);
    a.config.columns = '6';
    return live.copy(FILE, BASE);
  });
  assert.equal(w.columns(), '3');
  assert.equal(store.get(FILE, `${BASE}/config/columns`), '3');
  w.stop();
});

test('live.current, live.base, live.files, live.content, live.ctx and live.get share one object per version; live.copy does not', () => {
  const store = storeWith();
  const live = createLive(store);
  const current = live.current(FILE);
  const base = live.base(FILE);
  const files = live.files;
  const content = live.content;
  const ctx = live.ctx;
  const got = live.get(FILE, BASE);
  assert.equal(live.current(FILE), current);
  assert.equal(live.base(FILE), base);
  assert.equal(live.files, files);
  assert.equal(live.content, content);
  assert.equal(live.ctx, ctx);
  assert.equal(live.get(FILE, BASE), got);
  assert.notEqual(live.copy(FILE, BASE), got);
  current.sections[0].widgets[0].config.columns = '9';
  assert.equal(live.current(FILE).sections[0].widgets[0].config.columns, '9');
  assert.equal(store.get(FILE, `${BASE}/config/columns`), '3');
  setColumns(store, '5');
  assert.notEqual(live.current(FILE), current);
  assert.equal(live.current(FILE).sections[0].widgets[0].config.columns, '5');
});

