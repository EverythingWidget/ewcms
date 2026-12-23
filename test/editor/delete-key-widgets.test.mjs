import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../src/editor/store.js';
import { createKeys } from '../../src/editor/keys.js';
import { ui, setMode, selectWidgets, selectLink } from '../../src/editor/svelte/state/ui.svelte.js';
import { toasts } from '../../src/editor/svelte/state/toasts.svelte.js';

globalThis.Element ??= class Element {};

const FILE = 'pages/x.json';
const page = () => ({
  sections: [
    {
      id: 'sec-a',
      widgets: [
        { id: 'a1', type: 'text', layout: { base: { col: 1, span: 10, row: 1, rows: 2 } } },
        { id: 'a2', type: 'text', layout: { base: { col: 20, span: 10, row: 1, rows: 2 } } },
        { id: 'a3', type: 'text', layout: { base: { col: 40, span: 10, row: 1, rows: 2 } } },
      ],
    },
  ],
});

function setup() {
  const store = createStore();
  store.load({ [FILE]: page() });
  let linksDeleted = 0;
  const onKey = createKeys({
    store,
    bridge: { path: () => '/', doc: null, editWidget: () => false },
    overlay: { deleteLink: () => linksDeleted++, nudge: () => false },
    save: () => {},
    widgetAt: (id) => ({ file: FILE, at: 0, j: 0, id }),
  });
  setMode('edit');
  selectLink(null);
  selectWidgets([]);
  toasts.splice(0);
  const ids = () => store.current[FILE].sections[0].widgets.map((w) => w.id);
  return { store, onKey, ids, linksDeleted: () => linksDeleted };
}

async function press(onKey, k, target = { closest: () => null }) {
  const e = {
    key: k,
    target,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
  onKey(e);
  await new Promise((r) => setTimeout(r, 20));
  return e;
}

test('Delete with one widget selected removes that widget, clears the selection, offers Undo', async () => {
  const t = setup();
  selectWidgets(['a2']);
  assert.deepEqual(ui.multi, []);
  await press(t.onKey, 'Delete');
  assert.deepEqual(t.ids(), ['a1', 'a3']);
  assert.equal(ui.widget, null);
  assert.equal(toasts.at(-1)?.action?.label, 'Undo');
  t.store.undo();
  assert.deepEqual(t.ids(), ['a1', 'a2', 'a3']);
});

test('Backspace with one widget selected removes it too', async () => {
  const t = setup();
  selectWidgets(['a1']);
  await press(t.onKey, 'Backspace');
  assert.deepEqual(t.ids(), ['a2', 'a3']);
});

test('Delete with several widgets selected still removes them all', async () => {
  const t = setup();
  selectWidgets(['a1', 'a3']);
  await press(t.onKey, 'Delete');
  assert.deepEqual(t.ids(), ['a2']);
  assert.deepEqual(ui.multi, []);
});

test('Delete with a link selected removes the link, not the widget', async () => {
  const t = setup();
  selectWidgets(['a1']);
  selectLink('lnk-1');
  await press(t.onKey, 'Delete');
  assert.equal(t.linksDeleted(), 1);
  assert.deepEqual(t.ids(), ['a1', 'a2', 'a3']);
  selectLink(null);
});

test('Delete does nothing while typing in a field, or outside edit mode', async () => {
  const t = setup();
  selectWidgets(['a1']);
  await press(t.onKey, 'Delete', { closest: () => ({}) });
  assert.deepEqual(t.ids(), ['a1', 'a2', 'a3']);
  setMode('browse');
  await press(t.onKey, 'Delete');
  assert.deepEqual(t.ids(), ['a1', 'a2', 'a3']);
  setMode('edit');
});
