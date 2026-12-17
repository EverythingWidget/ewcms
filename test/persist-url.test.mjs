// A reload: the URL (path, `at`, `dialog`) says where the editor is, the session keeps only small
// in-place state (src/editor/svelte/state/persist.js, at.js). Runs the real modules: the test preload
// (test/helpers/svelte-plugin.mjs) compiles the *.svelte.js runes modules with Svelte's compileModule.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { restoreUi, restorePlace, writeUrl } from '../src/editor/svelte/state/persist.js';
import { ui, setForm } from '../src/editor/svelte/state/ui.svelte.js';
import { toasts } from '../src/editor/svelte/state/toasts.svelte.js';
import {
  argsOf,
  closeDialog,
  openDialog,
  openPageSettings,
} from '../src/editor/svelte/dialogs/dialogs.svelte.js';

const people = {
  items: [
    { id: 'noor', title: 'Noor' },
    { id: 'sam', title: 'Sam' },
  ],
};
const routes = { '/x/': { pid: 'pag-xxxx' }, '/new/': { pid: 'pag-aaaa' } };
const live = {
  files: {
    'site.json': { languages: ['nl', 'en'] },
    'pages/pag-xxxx.json': { sections: [] },
    'sources/people.json': people,
  },
  current: (file) => (file === 'sources/people.json' ? people : null),
  routeOf: (path) => routes[path],
};
let scrolled = [];
const doc = { querySelector: () => null };
const bridgeAt = (path) => ({
  path: () => path,
  api: { scrollTop: (y) => y !== undefined && scrolled.push(y) },
  doc,
});

let handlers, url, store;
function browser(href) {
  url = new URL(href, 'http://localhost');
  handlers = {};
  Object.assign(globalThis, {
    location: {
      get href() {
        return url.href;
      },
      get search() {
        return url.search;
      },
      get pathname() {
        return url.pathname;
      },
      get hash() {
        return url.hash;
      },
    },
    history: { state: null, replaceState: (_s, _t, h) => (url = new URL(h, url)) },
    sessionStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    addEventListener: (type, fn) => (handlers[type] = fn),
    document: { querySelector: () => null },
    requestAnimationFrame: (f) => f(),
    CSS: { escape: (s) => s },
  });
}
const search = () => decodeURIComponent(url.search);

beforeEach(() => {
  store = new Map();
  scrolled = [];
  toasts.length = 0;
  Object.assign(ui, {
    panel: 'areas',
    mode: 'browse',
    pageTab: null,
    themeElement: '',
    dialogs: [],
    sources: { file: '', index: 0, property: '', edit: null },
    media: { key: '', filter: 'all', pick: '', multi: null },
    target: { kind: 'page', pid: 'pag-xxxx', path: '/x/', title: 'X' },
  });
  ui.library = { name: '' };
  ui.sections = {};
  ui.form = '';
});

async function open(href, path = '/x/') {
  ui.dialogs = []; // a fresh page
  browser(href);
  const bridge = bridgeAt(path);
  restoreUi(bridge, live);
  await restorePlace();
}

test('at=theme reloads on the main menu: the Theme panel is never the panel, no error toast (#177)', async () => {
  await open('/x/?edit&at=theme');
  assert.deepEqual([ui.panel, ui.mode, ui.themeElement], ['areas', 'browse', '']);
  assert.equal(toasts.length, 0);
  writeUrl();
  assert.equal(search(), '?edit');
  await open('/x/?edit&at=theme/layout');
  assert.deepEqual([ui.panel, ui.themeElement], ['theme', 'layout']);
});

test('the address opens the screen it names: panel, tab, sub-panel', async () => {
  await open('/x/?edit&at=page/motion');
  assert.deepEqual([ui.panel, ui.mode, ui.pageTab], ['pages', 'edit', 'motion']);
  assert.equal(ui.sections['pagetab:pages/pag-xxxx.json'], 'motion', "the page's own tab");

  await open('/x/?edit&at=header/elements');
  assert.deepEqual(
    [ui.panel, ui.mode, ui.target.id, ui.sections.headertab],
    ['header', 'edit', 'header', 'elements'],
  );

  await open('/__type/?edit&at=theme/typography', '/__type/');
  assert.deepEqual([ui.panel, ui.mode, ui.themeElement], ['theme', 'browse', 'typography']);

  await open('/x/?edit&at=animations/fade-up');
  assert.deepEqual([ui.panel, ui.library.name], ['animations', 'fade-up']);

  await open('/x/?edit&at=pages');
  assert.deepEqual([ui.panel, ui.mode], ['pages', 'browse']);

  await open('/x/?edit');
  assert.deepEqual([ui.panel, ui.mode], ['areas', 'browse'], 'no at: the Areas list');
});

test('the URL beats the session', async () => {
  const session = {
    panel: 'theme',
    pageTab: 'style',
    themeElement: 'layout',
    mode: 'edit',
    part: { kind: 'part', id: 'footer', title: 'Footer' },
    sources: { file: 'sources/people.json', index: 1, property: 'title' },
    dialogs: ['sources', 'media'],
  };
  store.set('editor:ui', JSON.stringify(session));
  await open('/x/?edit&at=header/style');
  assert.deepEqual(
    [ui.panel, ui.mode, ui.target.id, ui.sections.headertab],
    ['header', 'edit', 'header', 'style'],
  );
  assert.deepEqual([ui.pageTab, ui.themeElement, ui.dialogs], [null, '', []]);

  store.set('editor:ui', JSON.stringify(session));
  await open('/x/?edit');
  assert.deepEqual(
    [ui.panel, ui.mode, ui.dialogs],
    ['areas', 'browse', []],
    'no at: not the last panel',
  );
});

test('a bad at opens the Areas list with an error toast; old tab= and view= links open it too', async () => {
  await open('/x/?edit&at=pagess');
  assert.equal(ui.panel, 'areas');
  assert.equal(toasts.length, 1);
  assert.equal(toasts[0].kind, 'error');
  assert.match(toasts[0].text, /pagess/);

  toasts.length = 0;
  for (const old of [
    '?edit&tab=theme',
    '?edit&view=header',
    '?edit&tab=pages&pages=/',
    '?edit&tab=nav',
  ]) {
    await open(`/x/${old}`);
    assert.deepEqual([ui.panel, ui.mode], ['areas', 'browse'], old);
  }
  assert.equal(toasts.length, 0);
});

test('moving updates the URL, and the path follows the page', async () => {
  await open('/x/?edit');
  const go = (changes) => {
    Object.assign(ui, changes);
    writeUrl();
    return search();
  };
  assert.equal(go({}), '?edit');
  assert.equal(go({ panel: 'pages' }), '?edit&at=pages');
  ui.target = { kind: 'page', pid: 'pag-xxxx', path: '/x/', title: 'X' };
  assert.equal(go({ mode: 'edit', pageTab: 'sections' }), '?edit&at=page');
  // Page motion and Page style are the page's forms, at the page (#174, Part 3)
  assert.equal(go({ pageTab: 'motion' }), '?edit&at=page&form=pag-xxxx/motion');
  assert.equal(go({ pageTab: 'style' }), '?edit&at=page&form=pag-xxxx/style');
  url = new URL('/about/?edit&at=page&form=pag-xxxx/style', url); // the preview moved to another page
  assert.equal(go({}), '?edit&at=page&form=pag-xxxx/style');
  assert.equal(url.pathname, '/about/');
  assert.equal(go({ pageTab: 'sections' }), '?edit&at=page');
  assert.equal(go({ panel: 'theme', mode: 'browse', pageTab: null }), '?edit&at=theme');
  assert.equal(go({ themeElement: 'typography' }), '?edit&at=theme&form=typography');
  assert.equal(go({ themeElement: '' }), '?edit&at=theme');
  // the Header's tab is always in its form, the start one too
  assert.equal(go({ panel: 'header', mode: 'edit' }), '?edit&at=header&form=header/menu');
  ui.sections.headertab = 'elements';
  assert.equal(go({}), '?edit&at=header&form=header/elements');
  assert.equal(go({ panel: 'animations', mode: 'browse' }), '?edit&at=animations');
  ui.library = { name: 'fade up' };
  // a library animation is its inline form under at=animations (#175 Part 4d)
  assert.equal(go({}), '?edit&at=animations&form=animation/fade%20up');
  assert.equal(go({ panel: 'areas' }), '?edit');
});

test('a Sources item and its property are the form at the Sources area; closing leaves the place (#174)', async () => {
  await open('/x/?edit&at=pages');
  openDialog('sources', { file: 'sources/people.json', index: 1, property: '', edit: null });
  writeUrl();
  assert.equal(search(), '?edit&at=sources&form=source/people/items/sam');
  ui.sources = { ...ui.sources, property: 'title' };
  writeUrl();
  assert.equal(search(), '?edit&at=sources&form=source/people/items/sam/title');
  closeDialog();
  writeUrl();
  assert.equal(search(), '?edit&at=pages');
});

test('a Media image and a Sources item round-trip a reload as at and form (#174)', async () => {
  await open('/x/?edit&at=page/style');
  openDialog('media', { ...ui.media, key: 'photos/a b.webp' });
  writeUrl();
  assert.equal(search(), '?edit&at=media&form=media/photos/a b.webp');

  const shown = url.href;
  ui.media = { key: '', filter: 'all', pick: '', multi: null };
  await open(shown);
  assert.deepEqual(ui.dialogs, ['media']);
  assert.equal(ui.media.key, 'photos/a b.webp');
  assert.equal(ui.form, '', "the image's form is the dialog's, not ui.form");
  writeUrl();
  assert.equal(url.href, shown);

  await open('/x/?edit&at=sources&form=source/people/sam/title');
  assert.deepEqual(ui.dialogs, ['sources']);
  assert.deepEqual(
    [ui.sources.file, ui.sources.index, ui.sources.property],
    ['sources/people.json', 1, 'title'],
  );
  writeUrl();
  assert.equal(search(), '?edit&at=sources&form=source/people/items/sam/title');

  await open('/x/?edit&at=sources/people');
  assert.deepEqual([ui.dialogs, ui.sources.file], [['sources'], 'sources/people.json']);
  assert.equal(ui.panel, 'areas', 'Sources opens over the Areas list');

  await open('/x/?edit&at=media');
  assert.deepEqual([ui.dialogs, ui.media.key], [['media'], '']);
  assert.equal(toasts.length, 0);
});

test('old dialog=sources and dialog=media links open the same screen, now told as at and form (#174)', async () => {
  await open('/x/?edit&at=pages&dialog=sources/people/sam/title');
  assert.deepEqual(ui.dialogs, ['sources']);
  assert.deepEqual(
    [ui.sources.file, ui.sources.index, ui.sources.property],
    ['sources/people.json', 1, 'title'],
  );
  writeUrl();
  assert.equal(search(), '?edit&at=sources&form=source/people/items/sam/title');
  closeDialog();
  writeUrl();
  assert.equal(search(), '?edit&at=pages', 'the old place stays under it');

  await open('/x/?edit&at=page/style&dialog=media/photos/a b.webp');
  assert.deepEqual([ui.panel, ui.pageTab], ['pages', 'style']);
  assert.deepEqual([ui.dialogs, ui.media.key], [['media'], 'photos/a b.webp']);
  writeUrl();
  assert.equal(search(), '?edit&at=media&form=media/photos/a b.webp');
});

test('dialog=page-settings reopens Page settings for the page in the path', async () => {
  ui.target = { kind: 'page', pid: 'pag-aaaa', path: '/new/', title: 'New' };
  await open('/new/?edit&at=page/sections&dialog=page-settings', '/new/');
  assert.equal(ui.panel, 'pages');
  assert.deepEqual(ui.dialogs, ['pageSettings']);
  assert.deepEqual({ ...argsOf('pageSettings') }, { file: 'pages/pag-aaaa.json', title: 'New' });
  writeUrl();
  assert.equal(
    search(),
    '?edit&at=page&form=pag-aaaa',
    'the old link is written as the form (#174)',
  );
});

test('form=wdg-<id>/<tab>[/<field>] and form=sec-<id>/<tab> open that popup on its tab; the tab is in the URL (#174)', async () => {
  const page = live.files['pages/pag-xxxx.json'];
  live.files['pages/pag-xxxx.json'] = {
    sections: [{ id: 'sec-ud3l', widgets: [{ id: 'wdg-ab7l', type: 'text' }] }],
  };
  try {
    await open('/x/?edit&at=page&form=wdg-ab7l/layout/width');
    assert.equal(ui.widget, 'wdg-ab7l', 'the widget is selected');
    assert.equal(ui.popup, true, 'its popup is open');
    assert.equal(ui.form, 'wdg-ab7l/layout/width', 'the form path and its tab stay');
    writeUrl();
    assert.equal(search(), '?edit&at=page&form=wdg-ab7l/layout/width');

    ui.popup = false;
    await open('/x/?edit&at=page&form=sec-ud3l/style');
    assert.equal(ui.section, 'sec-ud3l', "the section's popup is open");
    assert.equal(ui.widget, null);
    assert.equal(ui.form, 'sec-ud3l/style');
    writeUrl();
    assert.equal(search(), '?edit&at=page&form=sec-ud3l/style');
  } finally {
    live.files['pages/pag-xxxx.json'] = page;
  }
});

test('form=pag-<id> opens Page settings for that page, the one in the path or another; closing leaves at (#174)', async () => {
  ui.target = { kind: 'page', pid: 'pag-xxxx', path: '/x/', title: 'X' };
  await open('/x/?edit&at=page&form=pag-xxxx');
  assert.deepEqual(ui.dialogs, ['pageSettings']);
  assert.deepEqual({ ...argsOf('pageSettings') }, { file: 'pages/pag-xxxx.json', title: 'X' });
  writeUrl();
  assert.equal(search(), '?edit&at=page&form=pag-xxxx');
  closeDialog();
  writeUrl();
  assert.equal(search(), '?edit&at=page');

  openPageSettings({ file: 'pages/pag-other.json', title: 'Other' });
  writeUrl();
  assert.equal(search(), '?edit&at=page&form=pag-other', "another page's settings name it");
});

test('old Theme, Header and Page at= links open the same screen and are written as at and form (#174)', async () => {
  ui.target = { kind: 'page', pid: 'pag-xxxx', path: '/x/', title: 'X' };
  const rows = [
    ['theme/color', ['theme', 'browse'], '?edit&at=theme&form=color'],
    ['theme/typography', ['theme', 'browse'], '?edit&at=theme&form=typography'],
    ['theme/layout', ['theme', 'browse'], '?edit&at=theme&form=layout'],
    ['header', ['header', 'edit'], '?edit&at=header&form=header/menu'],
    ['header/style', ['header', 'edit'], '?edit&at=header&form=header/style'],
    ['page/style', ['pages', 'edit'], '?edit&at=page&form=pag-xxxx/style'],
    ['page/motion', ['pages', 'edit'], '?edit&at=page&form=pag-xxxx/motion'],
  ];
  for (const [old, screen, now] of rows) {
    ui.target = { kind: 'page', pid: 'pag-xxxx', path: '/x/', title: 'X' }; // the page the preview shows
    await open('/x/?edit&at=' + old);
    assert.deepEqual([ui.panel, ui.mode], screen, old);
    writeUrl();
    assert.equal(search(), now, old);
  }
});

test('a new Theme, Header and Page link round-trips (#174)', async () => {
  ui.target = { kind: 'page', pid: 'pag-xxxx', path: '/x/', title: 'X' };
  for (const link of [
    '?edit&at=theme&form=color',
    '?edit&at=theme&form=layout',
    '?edit&at=header&form=header/menu',
    '?edit&at=header&form=header/elements',
    '?edit&at=page&form=pag-xxxx/style',
    '?edit&at=page&form=pag-xxxx/motion',
  ]) {
    ui.target = { kind: 'page', pid: 'pag-xxxx', path: '/x/', title: 'X' }; // the page the preview shows
    await open('/x/' + link);
    writeUrl();
    assert.equal(search(), link);
    assert.equal(ui.form, '', 'the place holds the form, not ui.form: ' + link);
  }
});

test('an action dialog is never in the URL: after a reload the address has no dialog, and nothing reopens', async () => {
  await open('/x/?edit&at=pages');
  for (const name of ['makeSynced', 'unsavedEdits', 'saveFailed', 'firstRun']) {
    ui.dialogs = [];
    openDialog(name);
    writeUrl();
    assert.equal(search(), '?edit&at=pages', name);
  }
  await open('/x/?edit&at=pages&dialog=publish');
  assert.deepEqual(ui.dialogs, []);
  assert.equal(toasts.length, 1, 'a dialog no address can name: an error toast');
});

test('the session keeps only small state: scroll, the selected text, open accordions, the Media filter', async () => {
  await open('/x/?edit&at=pages');
  ui.selection = { edit: 'pages/pag-xxxx.json#/title' };
  ui.sections = {
    'header:logo': true,
    'pagetab:pages/pag-xxxx.json': 'motion',
    headertab: 'elements',
  };
  ui.media = { key: 'photos/a.webp', filter: 'r2', pick: 'x', multi: null };
  ui.sources = { file: 'sources/people.json', index: 1, property: 'title', edit: null };
  ui.dialogs = ['media'];
  ui.themeElement = 'layout';
  handlers.pagehide();
  const kept = JSON.parse(store.get('editor:ui'));
  assert.deepEqual(Object.keys(kept).sort(), [
    'edit',
    'media',
    'page',
    'panelY',
    'path',
    'previewY',
    'sections',
  ]);
  assert.deepEqual(kept.sections, { 'header:logo': true });
  assert.deepEqual(kept.media, { filter: 'r2' });

  await open('/x/?edit');
  assert.deepEqual({ ...ui.sections }, { 'header:logo': true });
  assert.equal(ui.media.filter, 'r2');
});

test('a saved session finds its page by id: the scroll and the selected text come back', async () => {
  const kept = (page) =>
    store.set(
      'editor:ui',
      JSON.stringify({ path: '/old/', page, previewY: 240, edit: 'pages/pag-aaaa.json#/title' }),
    );
  const el = { dataset: { edit: 'pages/pag-aaaa.json#/title' } };
  const bridge = {
    ...bridgeAt('/new/'),
    doc: { querySelector: (sel) => (sel.includes('pag-aaaa') ? el : null) },
  };
  const reload = async () => {
    browser('/new/?edit&at=page');
    restoreUi(bridge, live);
    await restorePlace();
  };

  kept('pag-aaaa');
  await reload();
  assert.deepEqual(scrolled, [240]);
  assert.deepEqual(ui.selection, { edit: 'pages/pag-aaaa.json#/title', quiet: true });
  assert.equal(ui.picked?.el.dataset.edit, el.dataset.edit, 'edit mode: the text is picked too');

  // another page at that path now: not its place
  ui.selection = null;
  ui.picked = null;
  kept('pag-bbbb');
  await reload();
  assert.deepEqual(scrolled, [240]);
  assert.equal(ui.selection, null);
});

test('visitor clicks (browse): the text field comes back, nothing is picked', async () => {
  store.set(
    'editor:ui',
    JSON.stringify({ path: '/new/', page: 'pag-aaaa', edit: 'pages/pag-aaaa.json#/title' }),
  );
  const el = { dataset: { edit: 'pages/pag-aaaa.json#/title' } };
  browser('/new/?edit&at=pages');
  ui.picked = null;
  restoreUi({ ...bridgeAt('/new/'), doc: { querySelector: () => el } }, live);
  await restorePlace();
  assert.deepEqual(ui.selection, { edit: 'pages/pag-aaaa.json#/title', quiet: true });
  assert.equal(ui.picked, null);
});

test('a new link round-trips: at and form come back as they were written (#174)', async () => {
  const page = live.files['pages/pag-xxxx.json'];
  live.files['pages/pag-xxxx.json'] = {
    sections: [{ id: 'sec-ud3l', widgets: [{ id: 'wdg-ab7l', type: 'text' }] }],
  };
  try {
    await open('/x/?edit&at=pages&form=wdg-ab7l/layout/width');
    assert.equal(ui.form, 'wdg-ab7l/layout/width');
    writeUrl();
    assert.equal(search(), '?edit&at=pages&form=wdg-ab7l/layout/width');
    assert.equal(toasts.length, 0);
  } finally {
    live.files['pages/pag-xxxx.json'] = page;
  }
});

test('a loaded inline form wins: at moves to the screen that draws it; a popup leaves at alone (#174)', async () => {
  await open('/x/?edit&at=pages&form=header/elements');
  assert.deepEqual([ui.panel, ui.mode, ui.sections.headertab], ['header', 'edit', 'elements']);
  writeUrl();
  assert.equal(search(), '?edit&at=header&form=header/elements');

  await open('/x/?edit&at=pages&form=typography');
  assert.deepEqual([ui.panel, ui.themeElement], ['theme', 'typography']);

  await open('/x/?edit&at=pages&form=pag-xxxx/style');
  assert.deepEqual([ui.panel, ui.mode, ui.pageTab], ['pages', 'edit', 'style']);
  assert.equal(ui.sections['pagetab:pages/pag-xxxx.json'], 'style');

  await open('/x/?edit&at=page/motion&form=wdg-ab7l/content');
  assert.deepEqual([ui.panel, ui.mode, ui.pageTab], ['pages', 'edit', 'motion']);
});

test('a page form is looked up in the language of the page path (#174)', async () => {
  await open('/en/x/?edit&at=pages&form=pag-xxxx/motion', '/en/x/');
  assert.deepEqual([ui.panel, ui.pageTab], ['pages', 'motion']);
  await open('/en/x/?edit&at=pages&form=pag-zzzz/motion', '/en/x/');
  assert.deepEqual([ui.panel, ui.mode], ['pages', 'browse'], 'an unknown page leaves at alone');
});

test('a click sets focus first; the URL write follows and is never awaited (#174)', async () => {
  await open('/x/?edit&at=pages');
  const focusAtWrite = [];
  const { history, document } = globalThis;
  const replace = history.replaceState;
  history.replaceState = (...args) => {
    focusAtWrite.push(document.activeElement);
    replace(...args);
  };
  // the click: the form opens on its tab and its field gets focus, before any URL write
  setForm('wdg-ab7l/layout');
  document.activeElement = 'width';
  assert.equal(search(), '?edit&at=pages', 'the click itself writes no URL');
  assert.equal(writeUrl(), undefined, 'the write returns nothing to await');
  assert.deepEqual(focusAtWrite, ['width']);
  assert.equal(search(), '?edit&at=pages&form=wdg-ab7l/layout');
});

test('form=add-page, form=publish and form=about open their dialog and stay in the URL; closing drops the form (#175 Part 2)', async () => {
  for (const [form, dialog] of [
    ['add-page', 'addPage'],
    ['publish', 'publish'],
    ['about', 'about'],
  ]) {
    await open(`/x/?edit&at=pages&form=${form}`);
    assert.deepEqual(ui.dialogs, [dialog], form);
    assert.equal(ui.form, '', 'the dialog holds it, not ui.form');
    writeUrl();
    assert.equal(search(), `?edit&at=pages&form=${form}`);
    closeDialog();
    writeUrl();
    assert.equal(search(), '?edit&at=pages');
  }
  assert.equal(toasts.length, 0);
});

test('old dialog=about links open About and are written as form=about; opening Publish writes form=publish (#175 Part 2)', async () => {
  await open('/x/?edit&dialog=about');
  assert.deepEqual(ui.dialogs, ['about']);
  writeUrl();
  assert.equal(search(), '?edit&form=about');
  closeDialog();
  openDialog('publish');
  writeUrl();
  assert.equal(search(), '?edit&form=publish');
});

test('a stale form falls back field -> tab -> form -> at -> main sidebar menu, with an error toast and a console.warn; the URL is what opened (#176)', async () => {
  const page = live.files['pages/pag-xxxx.json'];
  live.files['pages/pag-xxxx.json'] = {
    sections: [{ id: 'sec-ud3l', widgets: [{ id: 'wdg-ab7l', type: 'text' }] }],
  };
  const warned = [];
  const warn = console.warn;
  console.warn = (...args) => warned.push(args.join(' '));
  const reopen = async (href) => {
    toasts.length = 0;
    warned.length = 0;
    ui.popup = false;
    await open(href);
    writeUrl();
  };
  try {
    // missing field -> its tab
    await reopen('/x/?edit&at=page&form=wdg-ab7l/content/gone');
    assert.equal(search(), '?edit&at=page&form=wdg-ab7l/content');
    assert.equal(ui.popup, true, "the widget's popup opens on the tab");
    assert.equal(toasts.length, 1);
    assert.equal(toasts[0].kind, 'error');
    assert.equal(warned.length, 1);
    assert.match(warned[0], /^\[ewcms\] /);
    assert.match(warned[0], /form=wdg-ab7l\/content\/gone/);
    assert.match(warned[0], /form=wdg-ab7l\/content$/);

    // missing tab -> the form (Site settings opens on its first tab)
    await reopen('/x/?edit&at=pages&form=site-settings/gone');
    assert.equal(search(), '?edit&at=pages&form=site-settings/general');
    assert.match(warned[0], /form=site-settings\/gone.*form=site-settings$/);

    // missing form -> at
    await reopen('/x/?edit&at=page&form=wdg-gone/layout');
    assert.equal(search(), '?edit&at=page');
    assert.equal(ui.popup, false);
    assert.equal(toasts.length, 1);
    assert.match(warned[0], /form=wdg-gone\/layout.*at=page$/);

    // missing at -> the main sidebar menu
    await reopen('/x/?edit&at=gone');
    assert.equal(search(), '?edit');
    assert.equal(ui.panel, 'areas');
    assert.equal(toasts.length, 1);
    assert.match(warned[0], /at=gone.*main sidebar menu/);

    // a live path: no toast, no warning
    await reopen('/x/?edit&at=page&form=wdg-ab7l/content/body');
    assert.equal(search(), '?edit&at=page&form=wdg-ab7l/content/body');
    assert.deepEqual([toasts.length, warned.length], [0, 0]);
  } finally {
    console.warn = warn;
    live.files['pages/pag-xxxx.json'] = page;
  }
});
