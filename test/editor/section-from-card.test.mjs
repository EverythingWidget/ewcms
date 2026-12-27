import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule } from '../helpers/dom.mjs';
import { createStore } from '../../src/editor/store.js';
import { readContentDir } from '../../src/cli/content.mjs';
import { SITE_A } from '../fixtures/index.mjs';
import { setItemEdit } from '../../src/editor/lib/item-section.js';
import { removeWidgets } from '../../src/editor/overlay/layout-ops.js';

const FILE = 'pages/pag-gk6t.json';
const SCHEMA = 'sources/people.schema.json';
const SOURCE = 'sources/people.json';

let SectionsList;
let PageHead;
let mount;
let unmount;
let flushSync;
let createLive;
let ui;

before(async () => {
  ({ Component: SectionsList, mount, unmount, flushSync } = await load('sections/SectionsList.svelte'));
  ({ Component: PageHead } = await load('content/PageHead.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
  ({ ui } = await loadModule('state/ui.svelte.js'));
});

after(() => {
  ui.editFrom = '';
  setItemEdit({ path: '/', editFrom: '' });
  cleanup();
});

function site() {
  const files = structuredClone(readContentDir(SITE_A));
  files[SCHEMA].properties.push({ key: 'article', label: 'Artikel', type: 'section' });
  files[SOURCE].items[0].article = {
    id: 'sec-post',
    widgets: [{ id: 'wdg-one1', type: 'text', body: [{ style: 'paragraph', text: [{ t: 'Hi' }] }] }],
  };
  files[FILE].sections.push({ id: 'sec-from', from: { property: 'article' } });
  return files;
}

function mountList() {
  const store = createStore();
  store.load(site());
  const live = createLive(store);
  live.routeOf = () => ({
    source: 'people',
    album: { id: filesItem(store) },
    path: '/photography/people/noor-vermeer/',
  });
  ui.path = '/photography/people/noor-vermeer/';
  ui.editFrom = '';
  setItemEdit({ path: ui.path, editFrom: '' });
  ui.target = { kind: 'page', template: 'photography/people/[person]', path: ui.path };
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(SectionsList, {
    target,
    props: {
      live,
      bridge: { api: null, doc: null },
      file: FILE,
      onopen() {},
      onsection() {},
    },
  });
  flushSync();
  return {
    store,
    live,
    target,
    done() {
      unmount(app);
      target.remove();
    },
  };
}

const filesItem = (store) => store.current[SOURCE].items[0].id;

test('a linked section on an item page is a card titled Item · Label with From each item', () => {
  const w = mountList();
  try {
    const card = [...w.target.querySelectorAll('.card')].find((el) =>
      el.textContent.includes('Item · Artikel'),
    );
    assert.ok(card, 'the linked section card is drawn');
    assert.match(card.textContent, /From each item/);
    assert.ok(card.querySelector('.fa-id-card'));
    assert.ok(card.querySelector('[aria-label="Edit Artikel"]'));
    assert.equal(card.querySelector('[data-widget-item]'), null);
  } finally {
    w.done();
  }
});

test('the sections list drops a widget card after that widget is deleted', () => {
  const w = mountList();
  try {
    const card = w.target.querySelector('[data-widget-card]');
    assert.ok(card, 'a widget card is drawn');
    const id = card.dataset.widgetCard;
    const sections = w.store.get(FILE, '/sections');
    const at = sections.findIndex((s) => s.widgets?.some((widget) => widget.id === id));
    assert.ok(at >= 0);
    assert.equal(removeWidgets(w.store, FILE, at, [id]), true);
    flushSync();
    assert.equal(w.target.querySelector(`[data-widget-card="${id}"]`), null);
  } finally {
    w.done();
  }
});

test('editing a section on the page shows Done on the back bar', async () => {
  const store = createStore();
  store.load(site());
  const live = createLive(store);
  ui.editFrom = 'article';
  ui.path = '/photography/people/noor-vermeer/';
  ui.target = {
    kind: 'page',
    template: 'photography/people/[person]',
    pid: 'pag-gk6t',
    path: ui.path,
    title: 'People item',
  };
  ui.doneFrom = () => {
    ui.editFrom = '';
  };
  let left = false;
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(PageHead, {
    target,
    props: {
      live,
      actions: {
        setPanel() {
          left = true;
        },
      },
    },
  });
  flushSync();
  try {
    const done = target.querySelector('[aria-label="Done"]');
    assert.ok(done);
    done.click();
    flushSync();
    assert.equal(ui.editFrom, '');
    assert.equal(left, false);
  } finally {
    unmount(app);
    target.remove();
    ui.editFrom = '';
    ui.doneFrom = undefined;
  }
});
