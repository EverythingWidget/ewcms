import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';
import { createStore } from '../../src/editor/store.js';
import { readContentDir } from '../../src/cli/content.mjs';
import { PROPERTY_TYPE_NAMES } from '../../src/editor/lib/source-edit.js';
import { SITE_A } from '../fixtures/index.mjs';

const FILE = 'sources/people.json';
const SCHEMA = 'sources/people.schema.json';

const body = {
  id: 'sec-post',
  flow: 'stacked',
  widgets: [
    { id: 'wdg-one1', type: 'text', body: [{ style: 'paragraph', text: [{ t: 'A' }] }] },
    { id: 'wdg-two2', type: 'image', src: 'cover' },
    { id: 'wdg-tri3', type: 'text', body: [{ style: 'paragraph', text: [{ t: 'B' }] }] },
  ],
};

let SourcesDialog;
let mount;
let unmount;
let flushSync;
let createLive;
let ui;
let dialogs;

before(async () => {
  ({ Component: SourcesDialog, mount, unmount, flushSync } = await load('dialogs/SourcesDialog.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
  ({ ui } = await loadModule('state/ui.svelte.js'));
  dialogs = await loadModule('dialogs/dialogs.svelte.js');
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
});

after(() => {
  ui.editFrom = '';
  cleanup();
});

function filesWithSection() {
  const files = structuredClone(readContentDir(SITE_A));
  files[SCHEMA].properties.splice(3, 0, { key: 'article', label: 'Artikel', type: 'section' });
  files[FILE].items[0].article = structuredClone(body);
  return files;
}

async function openSources(files) {
  const store = createStore();
  store.load(files);
  const live = createLive(store);
  ui.sources = { file: FILE, index: 0, property: '', edit: null };
  dialogs.openSources({ file: FILE });
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(SourcesDialog, { target, props: { live, bridge: { focusEdit() {} } } });
  flushSync();
  return {
    store,
    target,
    async done() {
      await unmount(app);
      target.remove();
    },
  };
}

test('the source property type list adds Section after Rich text', () => {
  const names = Object.values(PROPERTY_TYPE_NAMES);
  assert.equal(names[names.indexOf('Rich text') + 1], 'Section');
});

test('a section property on an item shows the summary row, widget names and Edit on page', async () => {
  const w = await openSources(filesWithSection());
  try {
    const row = w.target.querySelector('.section-property');
    assert.ok(row, 'the section property is a summary row');
    assert.match(row.textContent, /Artikel/);
    assert.match(row.textContent, /3 widgets · Stacked/);
    assert.match(row.textContent, /Text, Image, Text/);
    assert.match(row.textContent, /Edit on page/);
    assert.match(row.textContent, /Opens this item's page with only this section editable\./);
    assert.ok(row.querySelector('.fa-object-group'));
  } finally {
    await w.done();
  }
});

test('the Properties type menu lists Section after Rich text', async () => {
  const w = await openSources(filesWithSection());
  try {
    const tab = [...w.target.querySelectorAll('[role="tab"]')].find(
      (t) => t.textContent.trim() === 'Properties',
    );
    tab.click();
    flushSync();
    const type = w.target.querySelector('[aria-haspopup="listbox"]');
    assert.ok(type, 'the Type field is a select');
    type.click();
    flushSync();
    const labels = [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent.trim());
    const rich = labels.indexOf('Rich text');
    assert.ok(rich >= 0, labels.join(', '));
    assert.equal(labels[rich + 1], 'Section');
  } finally {
    await w.done();
  }
});
