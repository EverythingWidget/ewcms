// Creating a source in the editor, and its Properties tab (issue #42): a New source is two files
// and asks only for a name; properties are added, removed (asking first when they hold data) and
// their keys are fixed; an item's id is its one key and renaming it moves every reference.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createStore } from '../src/editor/store.js';
import { sourcesOp } from '../src/editor/server/editor-server.mjs';
import { loadContent, readContentDir } from '../src/cli/content.mjs';
import { checkContent } from '../src/render/validate.js';
import { itemIdProblem, newItemId, newItemOf } from '../src/render/schemas.js';
import { pointer } from '../src/render/helpers.js';
import { sourceIds } from '../src/render/files.js';
import {
  newSource,
  propertyKeyOf,
  propertyUses,
  renameItemId,
  withoutProperty,
} from '../src/editor/lib/source-edit.js';
import { SITE_A } from './fixtures/index.mjs';
import { tempDir } from './helpers/temp-dir.mjs';
import { load, loadModule, cleanup, document, window } from './helpers/dom.mjs';
import { svelteNames } from './helpers/svelte-files.mjs';

after(cleanup);

const copyOfSite = () => {
  const root = tempDir('ewcms-source-');
  fs.cpSync(SITE_A, root, {
    recursive: true,
    filter: (p) => !/[\\/](dist|\.generated)([\\/]|$)/.test(p),
  });
  return root;
};

test('New source: a name makes the items file and a schema that starts with a Title and an Image', () => {
  const root = copyOfSite();
  const res = sourcesOp(root, { op: 'add', name: 'Treatments' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.id, 'treatments');
  const files = readContentDir(root);
  assert.deepEqual(files['sources/treatments.json'].items, []);
  const schema = files['sources/treatments.schema.json'];
  assert.equal(schema.label, 'Treatments');
  assert.deepEqual(
    schema.properties.map((p) => [p.key, p.type]),
    [
      ['title', 'text'],
      ['image', 'image'],
    ],
  );
  assert.equal(schema.properties[0].required, true);
  assert.ok(sourceIds(files).includes('treatments'));
  assert.deepEqual(checkContent('sources/treatments.schema.json', schema), []);
  // the site still loads, with the empty source
  assert.deepEqual(loadContent(root).sources.treatments, []);
});

test('New source: a taken name gets a number, an empty name is refused and writes nothing', () => {
  const root = copyOfSite();
  assert.equal(sourcesOp(root, { op: 'add', name: 'People' }).body.id, 'people-2');
  const before = fs.readdirSync(path.join(root, 'content', 'en', 'sources')).length;
  const none = sourcesOp(root, { op: 'add', name: '   ' });
  assert.equal(none.status, 400);
  assert.match(none.body.error, /name/);
  assert.equal(fs.readdirSync(path.join(root, 'content', 'en', 'sources')).length, before);
  assert.equal(newSource('', []), null);
});

test('a property key is made from its label, fixed after, and never clashes', () => {
  assert.equal(propertyKeyOf('From price', []), 'fromPrice');
  assert.equal(propertyKeyOf('From price', ['fromPrice']), 'fromPrice2');
  assert.equal(propertyKeyOf('Year 2026!', []), 'year2026');
  assert.equal(propertyKeyOf('2nd floor', []), 'p2ndFloor');
  assert.equal(propertyKeyOf('Id', []), 'idProperty', 'id is the item key, not a property');
  assert.equal(propertyKeyOf('   ', []), 'property');
});

test('removing a property that holds data: how many items hold it, and what is left', () => {
  const items = [
    { id: 'a', title: 'A', price: 5, note: '' },
    { id: 'b', title: 'B', price: 0, note: 'x' },
    { id: 'c', title: 'C', note: 'y' },
  ];
  assert.equal(propertyUses(items, { key: 'price', type: 'number' }), 1, 'a 0 is empty');
  assert.equal(propertyUses(items, { key: 'note', type: 'text' }), 2);
  assert.equal(propertyUses(items, { key: 'gone', type: 'text' }), 0);
  assert.deepEqual(withoutProperty(items, 'note'), [
    { id: 'a', title: 'A', price: 5 },
    { id: 'b', title: 'B', price: 0 },
    { id: 'c', title: 'C' },
  ]);
});

test('an item id: made from the title once, unique, slug-safe, a random one without a title', () => {
  assert.equal(newItemId('Noor Vermeer'), 'noor-vermeer');
  assert.equal(newItemId('Noor Vermeer', new Set(['noor-vermeer'])), 'noor-vermeer-2');
  assert.match(newItemId('   '), /^itm-[a-z0-9]{4}$/);
  const list = [{ id: 'a' }, { id: 'b' }];
  assert.equal(itemIdProblem('b', list, 0), 'Another item has this id');
  assert.equal(itemIdProblem('b', list, 1), '', 'its own id is fine');
  assert.match(itemIdProblem('Not Safe!', list, 0), /dashes/);
  assert.match(itemIdProblem('', list, 0), /id/);
  const made = newItemOf({ properties: [{ key: 'title', type: 'text' }] }, list);
  assert.match(made.id, /^[a-z0-9-]+$/);
  assert.notEqual(made.id, 'a');
});

test('renaming an item id: links, widgets showing it and matching values all follow, in one undo', () => {
  const store = createStore();
  store.load({
    'sources/people.json': { version: 1, items: [{ id: 'noor', title: 'Noor' }] },
    'sources/albums.json': {
      version: 1,
      items: [
        { id: 'one', title: 'One', person: 'noor' },
        { id: 'two', title: 'Two', person: 'other' },
      ],
    },
    'pages/pag-test.json': {
      sections: [
        {
          widgets: [
            { id: 'wdg-1', source: { mode: 'item', from: 'people', id: 'noor' } },
            { id: 'wdg-2', source: { mode: 'item', from: 'places', id: 'noor' } },
            {
              id: 'wdg-3',
              config: { link: { item: { source: 'people', id: 'noor' } } },
              where: { rules: [{ property: 'person', param: 'person' }] },
            },
          ],
        },
      ],
    },
  });
  const edits = renameItemId(store.current, 'people', 'noor', 'noor-v');
  assert.deepEqual(
    edits.map((e) => `${e.file}:${e.parts.join('/')}`).sort(),
    [
      'pages/pag-test.json:sections/0/widgets/0/source/id',
      'pages/pag-test.json:sections/0/widgets/2/config/link/item/id',
      'sources/albums.json:items/0/person',
    ],
    'the places widget and the other album are not touched',
  );
  store.batch(() => {
    for (const e of edits) store.set(e.file, pointer(e.parts), e.value, { source: 'panel' });
  });
  assert.equal(store.current['sources/albums.json'].items[0].person, 'noor-v');
  assert.equal(store.current['sources/albums.json'].items[1].person, 'other');
  assert.equal(store.current['pages/pag-test.json'].sections[0].widgets[1].source.id, 'noor');
  store.undo();
  assert.equal(store.current['sources/albums.json'].items[0].person, 'noor', 'one undo');
  assert.equal(store.current['pages/pag-test.json'].sections[0].widgets[0].source.id, 'noor');
});

// The Sources window, mounted: its Properties tab and Add property, Remove (asks when there is data)
async function sourcesWindow() {
  const root = copyOfSite();
  const store = createStore();
  store.load(readContentDir(root));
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
  ui.sources = { file: 'sources/people.json', index: 0, property: '', edit: null };
  dialogs.openSources({ file: 'sources/people.json' });
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target, props: { live, bridge: {} } });
  flushSync();
  const q = (sel) => target.querySelector(sel);
  const byText = (sel, text) =>
    [...target.querySelectorAll(sel)].find((e) => e.textContent.trim() === text);
  const click = (el) => {
    el.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
    flushSync();
  };
  // linkedom does not turn a click on a submit button into a submit
  const submit = (form) => {
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    flushSync();
  };
  const type = (el, value) => {
    el.value = value;
    el.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
  };
  return {
    store,
    live,
    q,
    byText,
    click,
    submit,
    type,
    flushSync,
    names: () => [...target.querySelectorAll('.list-item-row__name')].map((e) => e.textContent.trim()),
    async done() {
      await unmount(app);
      target.remove();
    },
  };
}

const settle = () => new Promise((r) => setTimeout(r, 10));

test('the Properties tab: Add property shows the key before it is fixed, adds it to the list and the schema', async () => {
  const w = await sourcesWindow();
  try {
    w.click(w.byText('button', 'Properties'));
    const before = w.names();
    assert.ok(before.includes('Name'), before.join());
    w.click(w.byText('button', 'Add'));
    const label = w.q('form[aria-label="Add property"] input');
    w.type(label, 'Opening hours');
    assert.match(w.q('form[aria-label="Add property"]').textContent, /openingHours/);
    w.submit(w.q('form[aria-label="Add property"]'));
    // the list shows it at once (a regression: the list stayed as it was until the window reopened)
    assert.deepEqual(w.names(), [...before, 'Opening hours']);
    const added = w.live.schema('sources/people.json').properties.at(-1);
    assert.deepEqual(added, { key: 'openingHours', label: 'Opening hours', type: 'text' });
    // its key is fixed: shown, not an input
    assert.match(w.q('.sources-dialog__detail').textContent, /openingHours/);
    assert.equal(
      [...w.q('.sources-dialog__detail').querySelectorAll('input')].some((i) => i.value === 'openingHours'),
      false,
    );
  } finally {
    await w.done();
  }
});

test('Remove property: a property with data asks first (Cancel keeps it); an empty one goes at once', async () => {
  const w = await sourcesWindow();
  try {
    w.click(w.byText('button', 'Properties'));
    const pick = (name) =>
      w.click(
        [...document.querySelectorAll('.list-item-row')]
          .find((r) => r.textContent.includes(name))
          .querySelector('.list-item-row__main'),
      );
    const schemaKeys = () => w.live.schema('sources/people.json').properties.map((p) => p.key);
    const people = w.store.current['sources/people.json'].items;
    const key = w.live
      .schema('sources/people.json')
      .properties.find((p) => p.key === 'location').key;
    assert.ok(people.some((p) => p[key]));
    pick('Location');
    w.click(w.byText('button', 'Remove'));
    assert.match(
      w.q('.confirm').textContent.replace(/\s+/g, ' '),
      /\d+ items have a Location\. Remove it and its values\?/,
    );
    await settle(); // focus goes there after a tick
    assert.equal(document.activeElement.textContent.trim(), 'Cancel', 'focus starts on Cancel');
    w.click(w.byText('.confirm button', 'Cancel'));
    assert.ok(schemaKeys().includes('location'));
    assert.equal(w.q('.confirm'), null);
    w.click(w.byText('button', 'Remove'));
    await settle();
    w.click(w.byText('.confirm button', 'Remove'));
    assert.ok(!schemaKeys().includes('location'));
    assert.ok(w.store.current['sources/people.json'].items.every((p) => !('location' in p)));
    // a property no item holds goes without asking
    w.click(w.byText('button', 'Add'));
    w.type(w.q('form[aria-label="Add property"] input'), 'Empty one');
    w.submit(w.q('form[aria-label="Add property"]'));
    w.click(w.byText('button', 'Remove'));
    await settle();
    assert.equal(w.q('.confirm'), null);
    assert.ok(!schemaKeys().includes('emptyOne'));
  } finally {
    await w.done();
  }
});

test('an item id in the Sources window: a taken id is refused; a new one moves the links to the item', async () => {
  const w = await sourcesWindow();
  try {
    const FILE = 'sources/people.json';
    const items = () => w.store.current[FILE].items;
    const PAGE = Object.keys(w.store.current).find((f) => f.startsWith('pages/'));
    const [first, second] = items();
    // a page that links to the first person, and a widget that shows it
    w.store.set(
      PAGE,
      '/sections',
      [
        {
          widgets: [
            { id: 'wdg-1', config: { link: { item: { source: 'people', id: first.id } } } },
            { id: 'wdg-2', source: { mode: 'item', from: 'people', id: first.id } },
          ],
        },
      ],
      { source: 'panel' },
    );
    const idInput = () => w.q('.sources-dialog__detail input');
    assert.equal(idInput().value, first.id);
    const edit = (value, event) => {
      idInput().value = value;
      idInput().dispatchEvent(new window.Event(event, { bubbles: true }));
      w.flushSync();
    };
    edit(second.id, 'input');
    edit(second.id, 'change');
    assert.match(w.q('.sources-dialog__detail').textContent, /Another item has this id/);
    assert.equal(items()[0].id, first.id, 'a taken id changes nothing');
    edit('first-renamed', 'input');
    edit('first-renamed', 'change');
    assert.equal(items()[0].id, 'first-renamed');
    const widgets = w.store.current[PAGE].sections[0].widgets;
    assert.equal(widgets[0].config.link.item.id, 'first-renamed');
    assert.equal(widgets[1].source.id, 'first-renamed');
    // one undo takes the id and its links back together
    w.store.undo();
    assert.equal(items()[0].id, first.id);
    assert.equal(w.store.current[PAGE].sections[0].widgets[0].config.link.item.id, first.id);
  } finally {
    await w.done();
  }
});

test('the New source form: asks only for a name, creates on submit, Esc cancels', async () => {
  const { Component, mount, unmount, flushSync } = await load('sources/NewSourceForm.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  const made = [];
  let cancelled = 0;
  const app = mount(Component, {
    target,
    props: { oncreate: (n) => made.push(n), oncancel: () => cancelled++ },
  });
  flushSync();
  try {
    const form = target.querySelector('form[aria-label="New source"]');
    const input = form.querySelector('input');
    const create = [...form.querySelectorAll('button')].find((b) =>
      /Create source/.test(b.textContent),
    );
    assert.equal(form.querySelectorAll('input').length, 1, 'a name, nothing else');
    assert.ok(create.disabled, 'no name, no source');
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    assert.deepEqual(made, []);
    input.value = '  Treatments ';
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
    assert.equal(create.disabled, false);
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(made, ['Treatments']);
    const esc = new window.Event('keydown', { bubbles: true, cancelable: true });
    esc.key = 'Escape';
    input.dispatchEvent(esc);
    assert.equal(cancelled, 1);
  } finally {
    await unmount(app);
    target.remove();
  }
});

test('the Properties tab: every property row is a ListItemRow with a grip; picking a row shows that property in the detail pane', async () => {
  const w = await sourcesWindow();
  try {
    w.click(w.byText('button', 'Properties'));
    const rows = () => [...w.q('.source-properties__list-items').querySelectorAll('.list-item-row')];
    assert.ok(rows().length >= 2);
    assert.ok(rows().every((r) => r.querySelector('button.list-item-row__grip')), 'a grip per property row');
    w.click(rows()[1].querySelector('.list-item-row__main'));
    const name = rows()[1].querySelector('.list-item-row__name').textContent.trim();
    assert.equal(w.q('.sources-dialog__detail .source-properties__item-title').textContent.trim(), name);
    assert.ok(rows()[1].classList.contains('is-selected'));
    assert.ok(!rows()[0].classList.contains('is-selected'));
  } finally {
    await w.done();
  }
});

test('one New source form: the Sources window and the source picker both use NewSourceForm', () => {
  const dir = new URL('../src/editor/svelte/', import.meta.url);
  const own = svelteNames().filter((f) => f.endsWith('.svelte'));
  const text = (f) => fs.readFileSync(new URL(f, dir), 'utf8');
  const makes = own.filter((f) => /aria-label="New source"/.test(text(f)));
  assert.deepEqual(makes, ['sources/NewSourceForm.svelte'], 'a second hand-written form');
  for (const f of ['dialogs/SourcesDialog.svelte', 'dialogs/ItemDialog.svelte'])
    assert.match(text(f), /<NewSourceForm\b/, f);
});
