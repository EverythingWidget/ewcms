import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { createStore } from '../../src/editor/store.js';
import { createSaveFlow } from '../../src/editor/save-flow.js';
import { createTargetNav } from '../../src/editor/target-nav.js';
import { createPreviewSync } from '../../src/editor/preview/preview-sync.js';
import { ui } from '../../src/editor/svelte/state/ui.svelte.js';
import { setItemEdit } from '../../src/editor/lib/item-section.js';
import {
  fakeBridge,
  fakeData,
  fakeLive,
  fakeOverlay,
  fakePointer,
  fakeReady,
  memoryStorage,
} from '../helpers/editor-fakes.mjs';

globalThis.CSS ??= { escape: (s) => String(s) };
globalThis.location = { href: 'http://test/people/anna/?edit', pathname: '/people/anna/' };
globalThis.history = { replaceState() {} };
const HOME = { kind: 'page', pid: 'pag-home', path: '/', title: 'Home' };
const ABOUT = { kind: 'page', pid: 'pag-abou', path: '/about/', title: 'About' };
const PEOPLE = {
  kind: 'page',
  pid: 'pag-peop',
  path: '/people/[person]/',
  title: 'People',
  template: 'people/[person]',
  items: [{ path: '/people/anna/' }, { path: '/people/noor/' }],
};

function setup() {
  const store = createStore();
  store.load({});
  const { document } = parseHTML(
    '<html><head></head><body><div data-router-view data-page-file="pages/pag-peop.json"></div></body></html>',
  );
  const bridge = fakeBridge({ doc: document, path: '/people/anna/' });
  const overlay = fakeOverlay();
  const live = fakeLive({
    routes: [
      { id: 'home', pid: 'pag-home', path: '/', title: 'Home' },
      { id: 'about', pid: 'pag-abou', path: '/about/', title: 'About' },
      { id: 'people/[person]', pid: 'pag-peop', path: '/people/anna/', title: 'Anna' },
      { id: 'people/[person]', pid: 'pag-peop', path: '/people/noor/', title: 'Noor' },
    ],
  });
  const saveFlow = createSaveFlow({
    store,
    bridge,
    data: fakeData(),
    storage: memoryStorage(),
    win: { addEventListener() {} },
    origin: 'http://test',
  });
  const nav = createTargetNav({
    store,
    live,
    bridge,
    overlay,
    saveFlow,
    startPath: () => '/people/anna/',
  });
  createPreviewSync({
    store,
    live,
    bridge,
    overlay,
    pointer: fakePointer(),
    ready: fakeReady(),
    nav,
    fonts: '',
    sendDraft: async () => {},
    draftDelay: 0,
  });
  ui.pages = [HOME, ABOUT, PEOPLE];
  ui.target = PEOPLE;
  ui.path = '/people/anna/';
  ui.editFrom = 'article';
  setItemEdit({ path: '/people/anna/' });
  return { nav, bridge };
}

beforeEach(() => {
  ui.editFrom = '';
  ui.originStack = [];
  ui.previewAt = {};
  setItemEdit({ path: '/' });
});

after(() => {
  ui.editFrom = '';
  setItemEdit({ path: '/' });
});

test('picking another page from an item section clears editFrom', () => {
  const { nav } = setup();
  nav.pickTarget(ABOUT);
  assert.equal(ui.editFrom, '');
});

test('staying on the same item page keeps editFrom', () => {
  const { nav } = setup();
  nav.pickTarget(PEOPLE, '/people/anna/');
  assert.equal(ui.editFrom, 'article');
});

test('preview navigate away from the item page clears editFrom', () => {
  const { bridge } = setup();
  bridge.shownPath = '/about/';
  bridge.emit('navigate', '/about/');
  assert.equal(ui.editFrom, '');
});

test('preview navigate on the same item page keeps editFrom', () => {
  const { bridge } = setup();
  bridge.emit('navigate', '/people/anna/');
  assert.equal(ui.editFrom, 'article');
});
