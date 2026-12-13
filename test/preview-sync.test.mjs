// The preview follows the editor (src/editor/preview-sync.js): what the preview's events do to the
// editor, and what an edit in the store does to the preview (theme and look in place, typed text
// patched in, sections rendered again, a reload only when the rule says so, the draft sent).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { createStore } from '../src/editor/store.js';
import { createPreviewSync } from '../src/editor/preview-sync.js';
import { createTargetNav } from '../src/editor/target-nav.js';
import { createSaveFlow } from '../src/editor/save-flow.js';
import { previewHtml } from '../src/editor/preview-render.js';
import { markRendered } from '../src/editor/layout-sync.js';
import { ui } from '../src/editor/svelte/state/ui.svelte.js';
import { toasts } from '../src/editor/svelte/state/toasts.svelte.js';
import { media } from '../src/editor/svelte/state/media.svelte.js';
import { HEADER, IMAGES, SITE, THEME, contentFromFiles, pageFileOf } from '../src/render/files.js';
import { getRoutes } from '../src/render/routes.js';
import { routed } from './helpers/routed.mjs';
import {
  fakeBridge,
  fakeData,
  fakeLive,
  fakeOverlay,
  fakePointer,
  fakeReady,
  memoryStorage,
  wait,
} from './helpers/editor-fakes.mjs';

globalThis.CSS ??= { escape: (s) => String(s) };
globalThis.location = { href: 'http://test/about/?edit', pathname: '/about/' };
globalThis.history = { replaceState: (_s, _t, url) => (globalThis.history.url = url) };

const PAGE = pageFileOf('pag-abou');
const SEC = 'sec-aaaa';
const page = () => ({
  version: 1,
  kind: 'page',
  id: 'pag-abou',
  sections: [
    {
      id: SEC,
      widgets: [
        {
          id: 'wdg-bbbb',
          type: 'button',
          label: 'Go',
          layout: { base: { col: 1, span: 30, row: 1 } },
          config: { link: { href: '/x' } },
        },
        {
          id: 'wdg-hero',
          type: 'hero',
          title: 'Noor',
          eyebrow: 'Hi',
          layout: { base: { col: 31, span: 60, row: 1 } },
        },
        {
          id: 'wdg-text',
          type: 'text',
          body: [{ style: 'paragraph', text: [{ t: 'Original words' }] }],
          layout: { base: { col: 1, span: 60, row: 3 } },
        },
      ],
    },
  ],
});
const FILES = () =>
  routed({
    'site.json': { name: 'Site', email: 'a@example.com' },
    'header.json': { version: 1, header: [{ label: 'About', page: 'pag-abou' }] },
    'theme.json': { version: 1 },
    'images.json': { version: 1, images: {} },
    'templates/tpl-abcd.json': { version: 1, name: 'Card' },
    'sources/people.json': { version: 1, items: [{ id: 'itm-aaaa', name: 'Noor' }] },
    home: { version: 1, kind: 'page', id: 'pag-home', sections: [] },
    about: page(),
  });

/** The editor with a preview showing /about/ as the real render makes it. */
function setup({ path = '/about/' } = {}) {
  const store = createStore();
  store.load(FILES());
  const { html } = previewHtml(store, media, { path: '/about/', file: PAGE, ids: [SEC] });
  const { document } = parseHTML(
    `<html><head></head><body><div data-router-view data-page-file="${PAGE}">${html[SEC]}</div></body></html>`,
  );
  const bridge = fakeBridge({ doc: document, path });
  bridge.patchText = (el, value) => (el.textContent = String(value));
  const overlay = fakeOverlay();
  const live = fakeLive({ routes: getRoutes(contentFromFiles(store.current)) });
  const saveFlow = createSaveFlow({
    store,
    bridge,
    data: fakeData(),
    storage: memoryStorage(),
    win: { addEventListener() {} },
    origin: 'http://test',
  });
  const nav = createTargetNav({ store, live, bridge, overlay, saveFlow, startPath: () => '/' });
  const drafts = [];
  const sync = createPreviewSync({
    store,
    live,
    bridge,
    overlay,
    pointer: fakePointer(),
    ready: fakeReady(),
    nav,
    fonts: '',
    sendDraft: async (files) => drafts.push(Object.keys(files)),
    draftDelay: 0,
  });
  sync.markSeen();
  bridge.emit('connect');
  bridge.calls.length = 0;
  ui.previewVersion = 0;
  const view = document.querySelector('[data-router-view]');
  markRendered(document, store, view);
  return { store, bridge, document, view, drafts, sync, overlay, nav, live };
}

beforeEach(() => {
  Object.assign(ui, {
    path: '/',
    previewVersion: 0,
    originStack: [],
    specimenFrom: '',
    picked: null,
  });
  ui.target = { kind: 'page', pid: 'pag-abou', path: '/about/', title: 'About' };
  ui.previewAt = {};
  toasts.length = 0;
});

const settle = () => wait(15);

test('the preview connecting: the theme and the look are put on it, and the editor takes it over', () => {
  const { store, bridge, document, overlay } = setup();
  store.set(THEME, '/color', { brand: '#cc2020' });
  bridge.emit('connect');
  assert.match(document.getElementById('theme-vars').textContent, /--brand:\s*#cc2020/);
  assert.equal(ui.previewVersion, 1);
  assert.ok(overlay.calls.includes('attach'));
  assert.equal(bridge.called('clicksChanged').length, 1);
});

test('a theme edit changes the preview in place and goes no further: no text or section pass, no reload', async () => {
  const { store, bridge, document, drafts, view } = setup();
  const before = view.innerHTML;
  store.set(THEME, '/color', { brand: '#2050cc' });
  await settle();
  assert.match(document.getElementById('theme-vars').textContent, /--brand:\s*#2050cc/);
  assert.deepEqual(drafts, [[THEME]]);
  assert.deepEqual(bridge.called('applyTexts'), []);
  assert.deepEqual(bridge.called('applyCurtain'), []);
  assert.deepEqual(bridge.called('reload'), []);
  assert.equal(view.innerHTML, before);
});

test('an undo of a theme edit puts the theme back on the preview too', () => {
  const { store, document } = setup();
  store.set(THEME, '/color', { brand: '#2050cc' });
  store.undo();
  assert.doesNotMatch(document.getElementById('theme-vars')?.textContent || '', /#2050cc/);
});

test("the page's own palette is put on the preview in place, with no reload", async () => {
  const { store, bridge, view } = setup();
  store.set(PAGE, '/palette', ['#2a241e', null, null, null, null]);
  await settle();
  assert.equal(view.dataset.palette, '#2a241e,,,,');
  assert.deepEqual(bridge.called('reload'), []);
});

test("a label typed in a widget's popup is patched into its element: the section is not rendered again", async () => {
  const { store, bridge, view, drafts } = setup();
  const section = view.querySelector('[data-sec]');
  store.set(PAGE, '/sections/0/widgets/0/label', 'Go on', {
    source: 'panel',
    key: 'text:label',
  });
  assert.match(view.querySelector('[data-widget="wdg-bbbb"]').textContent, /Go on/);
  assert.equal(view.querySelector('[data-sec]'), section, 'the same element: nothing swapped');
  assert.deepEqual(bridge.called('remountView'), []);
  assert.equal(bridge.called('applyCurtain').length, 1);
  assert.deepEqual(bridge.called('applyTexts'), []);
  await settle();
  assert.deepEqual(drafts, [[PAGE]]);
});

test('a patched edit that moves things asks the preview to flow its rows again', () => {
  const { store, bridge } = setup();
  store.set(PAGE, '/sections/0/widgets/0/config/textOverflow', 'wrap', { source: 'panel' });
  assert.equal(bridge.called('reflow').length, 1);
  assert.equal(bridge.called('refresh').length, 1);
  assert.deepEqual(bridge.called('remountView'), []);
});

test("a change the patch can't show renders the section again in place, and the texts are applied", () => {
  const { store, bridge, view } = setup();
  const section = view.querySelector('[data-sec]');
  store.set(PAGE, '/sections/0/widgets/1/title', undefined, { source: 'panel' });
  assert.notEqual(view.querySelector('[data-sec]'), section, 'the section was swapped');
  assert.equal(bridge.called('remountView').length, 1);
  assert.equal(bridge.called('applyTexts').length, 1);
  assert.deepEqual(bridge.called('applyCurtain'), []);
  assert.deepEqual(toasts, []);
});

test('an undo applies every text again (nothing says which changed)', () => {
  const { store, bridge } = setup();
  store.set(PAGE, '/sections/0/widgets/0/label', 'Go on', { source: 'panel', key: 'text:l' });
  bridge.calls.length = 0;
  store.undo();
  const [, opts] = bridge.called('applyTexts')[0];
  assert.equal(opts.force, true);
});

test("a Text being typed in the preview isn't rendered over, nor ended by an update", () => {
  const { store, bridge, view } = setup();
  const typing = view.querySelector('[data-widget="wdg-bbbb"] [data-edit]');
  Object.defineProperty(typing, 'isContentEditable', { value: true });
  const section = view.querySelector('[data-sec]');
  store.set(PAGE, '/sections/0/widgets/1/title', undefined, { source: typing });
  assert.equal(view.querySelector('[data-sec]'), section);
  assert.equal(bridge.called('applyTexts')[0][1].skip, typing);
});

test('no page in the preview (it is reloading): nothing is rendered, and no error is shown', () => {
  const { store, bridge, view } = setup({ path: '' });
  const section = view.querySelector('[data-sec]');
  store.set(PAGE, '/sections/0/widgets/1/title', undefined, { source: 'panel' });
  assert.equal(view.querySelector('[data-sec]'), section);
  assert.deepEqual(toasts, []);
  assert.deepEqual(bridge.called('remountView'), []);
});

test('edits come as one draft, sent after a pause, for every file edited', async () => {
  const { store, drafts } = setup();
  store.set(PAGE, '/sections/0/widgets/0/label', 'A', { source: 'panel', key: 'text:a' });
  store.set(HEADER, '/header/0/label', 'B', { source: 'panel', key: 'text:b' });
  assert.deepEqual(drafts, []);
  await settle();
  assert.equal(drafts.length, 1);
  assert.deepEqual(drafts[0].sort(), [HEADER, PAGE].sort());
});

test('opening the editor sends no draft and does not reload the preview', async () => {
  const { store, drafts, bridge } = setup();
  store.load(FILES());
  await settle();
  assert.deepEqual(drafts, []);
  assert.equal(bridge.called('reload').length, 0);
});

test('unsaved edits restored on open are sent to the preview', async () => {
  const { store, drafts } = setup();
  store.batch(() => store.set(PAGE, '/sections/0/widgets/0/label', 'Back', {}), {
    source: 'restore',
  });
  await settle();
  assert.equal(drafts.length, 1);
  assert.deepEqual(drafts[0], [PAGE]);
});

test('an edit after the editor opened still sends the draft', async () => {
  const { store, drafts } = setup();
  store.load(FILES());
  store.set(PAGE, '/sections/0/widgets/0/label', 'After', { source: 'panel', key: 'text:a' });
  await settle();
  assert.equal(drafts.length, 1);
  assert.deepEqual(drafts[0], [PAGE]);
});

test('a change the preview needs a reload for reloads it after the draft; an in-place one does not', async () => {
  const { store, bridge, drafts } = setup();
  store.set(PAGE, '/sections/0/widgets/0/label', 'A', { source: 'panel', key: 'text:a' });
  await settle();
  assert.deepEqual(bridge.called('reload'), []);
  store.set(IMAGES, '/images/x.jpg', { alt: 'x' });
  await settle();
  assert.equal(bridge.called('reload').length, 1);
  assert.equal(drafts.length, 2, 'the draft first');
});

test("the header's label text is typed in place; a label that comes or goes reloads", async () => {
  const { store, bridge } = setup();
  store.set(HEADER, '/header/0/label', 'About us', { source: 'panel', key: 'text:h' });
  await settle();
  assert.deepEqual(bridge.called('reload'), []);
  store.set(HEADER, '/header/0/label', '', { source: 'panel' });
  await settle();
  assert.equal(bridge.called('reload').length, 1);
});

test("the site's name is typed in place; any other site setting reloads", async () => {
  const { store, bridge } = setup();
  store.set(SITE, '/name', 'New name', { source: 'panel', key: 'text:n' });
  await settle();
  assert.deepEqual(bridge.called('reload'), []);
  store.set(SITE, '/email', 'b@example.com', { source: 'panel' });
  await settle();
  assert.equal(bridge.called('reload').length, 1);
});

test('a template or a source edit is shown in place: no reload', async () => {
  const { store, bridge, drafts } = setup();
  store.set('templates/tpl-abcd.json', '/name', 'Card 2', { source: 'panel' });
  await settle();
  assert.deepEqual(drafts.at(-1), ['templates/tpl-abcd.json']);
  assert.deepEqual(bridge.called('reload'), []);
});

test('a source edit renders again the sections that show its values, and only those', async () => {
  const { store, view, drafts } = setup();
  const section = view.querySelector('[data-sec]');
  store.set('sources/people.json', '/items/0/name', 'Noor V', { source: 'panel' });
  await settle();
  assert.deepEqual(drafts.at(-1), ['sources/people.json']);
  assert.equal(view.querySelector('[data-sec]'), section, 'nothing in it shows a source value');
  view.querySelector('[data-widget="wdg-bbbb"]').setAttribute('data-bound', '');
  store.set('sources/people.json', '/items/0/name', 'Noor W', { source: 'panel' });
  await settle();
  assert.notEqual(view.querySelector('[data-sec]'), section, 'it shows one: rendered again');
});

test('the preview showing another page: the editor follows it (path, address bar, target, one version more)', () => {
  const { bridge } = setup();
  ui.target = { kind: 'page', pid: 'pag-abou', path: '/about/', title: 'About' };
  bridge.shownPath = '/';
  bridge.emit('navigate', '/');
  assert.equal(ui.path, '/');
  assert.equal(ui.previewVersion, 1);
  assert.equal(globalThis.history.url, '/?edit');
  assert.equal(ui.target.path, '/');
  assert.equal(ui.target.pid, 'pag-home');
});

test('a part (Header, Footer) stays the target when the preview moves', () => {
  const { bridge } = setup();
  ui.target = { kind: 'part', id: 'header', title: 'Header' };
  ui.pages = [ui.target];
  bridge.emit('navigate', '/about/');
  assert.equal(ui.target.kind, 'part');
});

test("moving to a page that isn't a template's clears the way back; a template's page keeps it", () => {
  const { bridge } = setup();
  ui.originStack = [{ target: { kind: 'page', path: '/' } }];
  bridge.emit('navigate', '/__template/tpl-abcd/');
  assert.equal(ui.originStack.length, 1);
  bridge.emit('navigate', '/about/');
  assert.deepEqual(ui.originStack, []);
});

test('the preview reports a pick, a hover, a text pick and rich text: the editor shows them', () => {
  const { bridge } = setup();
  const el = { dataset: { edit: `${PAGE}#/title` } };
  bridge.emit('pick', el, 'text', { quiet: true });
  assert.deepEqual(ui.picked, { el, kind: 'text' });
  assert.deepEqual(ui.selection, { edit: `${PAGE}#/title`, quiet: true });
  bridge.emit('hover', el);
  assert.equal(ui.hoverEl.dataset.edit, `${PAGE}#/title`);
  bridge.emit('hover', null);
  assert.equal(ui.hoverEl, null);
  bridge.emit('textPick', 'pages/x.json#/a');
  assert.deepEqual(ui.selection, { edit: 'pages/x.json#/a' });
  bridge.emit('rich', { bold: true });
  assert.deepEqual(ui.rich, { bold: true });
});

test('a rich text finished in an item template sends the draft so its lists show it', async () => {
  const { bridge, drafts } = setup();
  bridge.emit('richDone', 'templates/tpl-abcd.json#/sections/0/widgets/0/body/');
  await settle();
  assert.equal(drafts.length, 1);
});

test('Add widget waits for the preview to settle, even when the preview never draws a frame', async () => {
  const { bridge, sync } = setup();
  bridge.doc = { defaultView: { requestAnimationFrame: () => {} } };
  const t = Date.now();
  await sync.settled();
  assert.ok(Date.now() - t < 1000, 'it stops waiting');
  assert.equal(bridge.called('reflow').length, 1);
  bridge.doc = null;
  await sync.settled();
  assert.equal(bridge.called('reflow').length, 2);
});

// #123: typing in a Text leaves the snapshot at the text before typing; an undo (or redo) that ends
// the typing redraws the Text from the content, even when the content is back at that snapshot.
function typedText({ deleteFirst = false } = {}) {
  const s = setup();
  // a widget deleted before the typing (the widgets after it move up one place in the list)
  if (deleteFirst) {
    const widgets = s.store.current[PAGE].sections[0].widgets.filter((w) => w.id !== 'wdg-bbbb');
    s.store.set(PAGE, '/sections/0/widgets', widgets);
  }
  const el = s.view.querySelector('[data-widget="wdg-text"] [data-edit]');
  Object.defineProperty(el, 'isContentEditable', { value: true });
  s.bridge.richEditing = true;
  s.bridge.rich = { widget: 'wdg-text' };
  s.bridge.endRich = () => {
    s.bridge.calls.push(['endRich']);
    s.bridge.richEditing = false;
    s.bridge.rich = null;
  };
  // one burst of typing: the store gets the typed words, the preview shows them as typed
  s.store.set(
    PAGE,
    `/sections/0/widgets/${s.store.current[PAGE].sections[0].widgets.findIndex((w) => w.id === 'wdg-text')}/body`,
    [{ style: 'paragraph', text: [{ t: 'Original words plus typed' }] }],
    { source: el, key: 'text:t' },
  );
  el.textContent = 'Original words plus typed';
  return { ...s, shown: () => s.view.querySelector('[data-widget="wdg-text"]').textContent };
}

test('a Text typed in, then undone to before the first keystroke: the preview shows the original text', () => {
  const { store, shown } = typedText();
  assert.match(shown(), /plus typed/);
  store.undo();
  assert.match(shown(), /Original words/);
  assert.doesNotMatch(shown(), /plus typed/);
});

test('a Text typed in, undone, then redone: the preview shows the typed text', () => {
  const { store, bridge, shown } = typedText();
  store.undo();
  bridge.richEditing = false;
  store.redo();
  assert.match(shown(), /Original words plus typed/);
});

// #123: a widget deleted, then a Text typed in one burst, then one undo: the undo is the typing's,
// so the Text shows its old words again and the deleted widget stays deleted.
test('a widget deleted, then a Text typed in, then one undo: the old text is back and the widget stays deleted', () => {
  const { store, view, shown } = typedText({ deleteFirst: true });
  assert.match(shown(), /plus typed/);
  store.undo();
  assert.match(shown(), /Original words/);
  assert.doesNotMatch(shown(), /plus typed/);
  assert.equal(
    store.current[PAGE].sections[0].widgets.some((w) => w.id === 'wdg-bbbb'),
    false,
    'the content still has no deleted widget',
  );
  assert.equal(view.querySelector('[data-widget="wdg-bbbb"]'), null, 'the preview shows none');
});
