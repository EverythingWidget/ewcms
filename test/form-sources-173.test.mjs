// Sources on the one Form (#173, Part 4a): a source item's fields are an inline form, built from
// the source's schema (sourceItemFormSchema), drawn by the one field loop in the Sources screen;
// the field in focus is the selected one (ui.selection).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/editor/store.js';
import { readContentDir } from '../src/cli/content.mjs';
import { resolveForm } from '../src/editor/forms/resolve.js';
import { sourceItemFormSchema } from '../src/editor/forms/schema.js';
import { SITE_A } from './fixtures/index.mjs';
import { load, loadModule, cleanup, document, window } from './helpers/dom.mjs';

after(cleanup);

const FILE = 'sources/people.json';

test('a source item form path gives its fields from the source schema, inline, saved into the item', () => {
  const files = readContentDir(SITE_A);
  const s = resolveForm('source/people/noor-vermeer', { content: files });
  assert.equal(s.surface, 'inline');
  assert.equal(s.save, FILE + '#/items/0');
  const byPointer = Object.fromEntries(s.fields.map((f) => [f.pointer, f]));
  assert.equal(byPointer['/title'].label, 'Name');
  assert.equal(byPointer['/year'].type, 'number');
  assert.ok(
    byPointer['/role'].half && byPointer['/agency'].half,
    'half-width properties stay half',
  );
  assert.ok(byPointer['/images/0'], 'an images property gives one field per image');
  assert.equal(resolveForm('source/people/noor-vermeer/title', { content: files }).field, 'title');
  // the same schema the Sources screen builds for that item
  const item = files[FILE].items[0];
  const own = sourceItemFormSchema(FILE, item, 0, files['sources/people.schema.json']);
  assert.deepEqual(
    own.fields.map((f) => f.pointer),
    s.fields.map((f) => f.pointer),
  );
});

async function sourcesWindow() {
  const store = createStore();
  store.load(readContentDir(SITE_A));
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const ui = (await loadModule('state/ui.svelte.js')).ui;
  const dialogs = await loadModule('dialogs/dialogs.svelte.js');
  Object.assign(globalThis, {
    innerWidth: 1280,
    innerHeight: 844,
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  });
  globalThis.CSS = { escape: (s) => s };
  const { Component, mount, unmount, flushSync } = await load('dialogs/SourcesDialog.svelte');
  ui.sources = { file: FILE, index: 0, property: '', edit: null };
  dialogs.openSources({ file: FILE });
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target, props: { live, bridge: { focusEdit() {} } } });
  flushSync();
  return {
    store,
    ui,
    target,
    flushSync,
    form: () => target.querySelector('[data-at="sources"]'),
    labels: () =>
      [...target.querySelectorAll('[data-at="sources"] label')].map((l) => l.textContent.trim()),
    async done() {
      await unmount(app);
      target.remove();
    },
  };
}

test('the Sources screen draws the item as an inline form at sources, through the one field loop', async () => {
  const w = await sourcesWindow();
  try {
    assert.ok(w.form(), 'the item editor is an inline form drawn at sources');
    const text = w.form().textContent;
    for (const label of ['Name', 'Role', 'Agency', 'Year', 'Summary', 'Id'])
      assert.ok(text.includes(label), label + ' is drawn');
    assert.equal(
      w.ui.form,
      'source/people/items/noor-vermeer',
      'the open form path names the item',
    );
    assert.ok(!/Edit in Sources/.test(w.form().innerHTML), 'no link to Sources from its own form');

    const name = w
      .form()
      .querySelector(
        '[data-edit="' +
          FILE +
          '#/items/0/title"] input, [data-edit="' +
          FILE +
          '#/items/0/title"] textarea',
      );
    name.value = 'Noor V';
    name.dispatchEvent(new window.Event('input', { bubbles: true }));
    w.flushSync();
    assert.equal(w.store.current[FILE].items[0].title, 'Noor V', 'typing saves into the item');
  } finally {
    await w.done();
  }
});

test('the field in focus is the selected one, and its key stays for the link to it', async () => {
  const w = await sourcesWindow();
  try {
    const edit = FILE + '#/items/0/role';
    const input = w.form().querySelector('[data-edit="' + edit + '"] input');
    input.dispatchEvent(new window.Event('focusin', { bubbles: true }));
    w.flushSync();
    assert.equal(w.ui.selection?.edit, edit);
    assert.equal(w.ui.sources.property, 'role');
  } finally {
    await w.done();
  }
});

test('#175 Part 4c: the Properties tab is an inline form at sources, told in the URL; New source never is the open form', async () => {
  const w = await sourcesWindow();
  try {
    const tab = [...w.target.querySelectorAll('[role="tab"]')].find(
      (t) => t.textContent.trim() === 'Properties',
    );
    tab.click();
    w.flushSync();
    assert.equal(w.ui.sources.tab, 'properties', 'the open tab is in ui.sources, for the URL');
    const text = w.form().textContent;
    assert.ok(
      text.includes('Label') && text.includes('Type'),
      'the property is edited in the form',
    );
    const label = w.form().querySelector('input');
    label.value = 'Full name';
    label.dispatchEvent(new window.Event('input', { bubbles: true }));
    label.dispatchEvent(new window.Event('change', { bubbles: true }));
    label.dispatchEvent(new window.Event('blur', { bubbles: true }));
    w.flushSync();
    assert.equal(
      w.store.current['sources/people.schema.json'].properties[0].label,
      'Full name',
      'it saves into the source schema as before',
    );

    w.ui.sources.file = '';
    w.flushSync();
    const before = w.ui.form;
    [...w.target.querySelectorAll('button')]
      .find((b) => b.textContent.includes('New source'))
      .click();
    w.flushSync();
    assert.ok(w.target.querySelector('form[aria-label="New source"]'), 'New source is open');
    assert.equal(w.ui.form, before, 'New source is transient: the open form stays');
  } finally {
    await w.done();
  }
});
