// The editor's URL keeps Sources' open property (&property=): writeUrl puts it in,
// restoreUi + restorePlace read it back (src/editor/svelte/persist.js). Runs the real module:
// the test preload (test/helpers/svelte-plugin.mjs) compiles the *.svelte.js runes modules with Svelte's compileModule.
import { test } from 'node:test';
import assert from 'node:assert/strict';


const people = {
  items: [
    { slug: 'noor', title: 'Noor' },
    { slug: 'sam', title: 'Sam' },
  ],
};
const live = { current: (file) => (file === 'sources/people.json' ? people : null) };
const bridge = {
  path: () => '/x/',
  api: { scrollTop: () => 0 },
  doc: { querySelector: () => null },
};

function browser(href) {
  let url = new URL(href, 'http://localhost');
  const store = new Map();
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
    addEventListener: () => {},
    document: { querySelector: () => null },
    requestAnimationFrame: (f) => f(),
  });
  return () => url;
}

test('&property= in the editor URL is written and read back', async () => {
  const urlNow = browser('/x/?edit&tab=pages&source=people&item=sam&property=title');
  const { restoreUi, restorePlace, writeUrl } = await import('../src/editor/svelte/persist.js');
  const { ui } = await import('../src/editor/svelte/ui.svelte.js');

  restoreUi(bridge, live);
  await restorePlace();
  assert.deepEqual(ui.modals, ['sources']);
  assert.equal(ui.sources.file, 'sources/people.json');
  assert.equal(ui.sources.index, 1);
  assert.equal(ui.sources.property, 'title');

  ui.sources = { ...ui.sources, property: 'slug' };
  writeUrl();
  assert.equal(urlNow().searchParams.get('property'), 'slug');
  assert.equal(urlNow().searchParams.get('item'), 'sam');

  ui.sources = { ...ui.sources, property: '' };
  writeUrl();
  assert.equal(urlNow().searchParams.has('property'), false);
});

test('an old ?tab=nav falls back to the areas', async () => {
  const urlNow = browser('/x/?edit&tab=nav');
  const { restoreUi, writeUrl } = await import('../src/editor/svelte/persist.js');
  const { ui } = await import('../src/editor/svelte/ui.svelte.js');

  restoreUi(bridge, live);
  assert.equal(ui.panel, 'areas');
  writeUrl();
  assert.equal(urlNow().searchParams.get('tab'), 'areas');
});

test('Media over Sources comes back in that order after a refresh, and in the URL', async () => {
  const urlNow = browser('/x/?edit&tab=pages&source=people&item=noor&media=photos/a.webp');
  const { restoreUi, restorePlace, writeUrl } = await import('../src/editor/svelte/persist.js');
  const { ui } = await import('../src/editor/svelte/ui.svelte.js');

  ui.modals = [];
  restoreUi(bridge, live);
  assert.deepEqual(ui.modals, ['media']); // Media at once, Sources once the page shows
  assert.equal(ui.media.key, 'photos/a.webp');
  assert.equal('open' in ui.media, false);
  await restorePlace();
  assert.deepEqual(ui.modals, ['sources', 'media']); // Sources under Media
  assert.equal(ui.sources.index, 0);
  writeUrl();
  assert.equal(urlNow().searchParams.get('media'), 'photos/a.webp');
  assert.equal(urlNow().searchParams.get('source'), 'people');
  ui.modals = ['sources'];
  writeUrl();
  assert.equal(urlNow().searchParams.has('media'), false);
  ui.modals = [];
  writeUrl();
  assert.equal(urlNow().searchParams.has('source'), false);
});

test('areas in the URL: a library link from before them opens Animations, a site part its own area', async () => {
  const { restoreUi, writeUrl } = await import('../src/editor/svelte/persist.js');
  const { ui } = await import('../src/editor/svelte/ui.svelte.js');

  // the Animations library was in Site settings: its old links open it in Animations
  let urlNow = browser('/x/?edit&tab=settings&animation=fade-up');
  restoreUi(bridge, live);
  assert.equal(ui.panel, 'animations');
  assert.equal(ui.library.name, 'fade-up');
  writeUrl();
  assert.equal(urlNow().searchParams.get('tab'), 'animations');
  assert.equal(urlNow().searchParams.get('animation'), 'fade-up');

  // an old Site settings link (tab=settings) is site-settings now, in the URL too
  urlNow = browser('/x/?edit&tab=settings');
  restoreUi(bridge, live);
  assert.equal(ui.panel, 'site-settings');
  writeUrl();
  assert.equal(urlNow().searchParams.get('tab'), 'site-settings');
  assert.equal(urlNow().searchParams.has('animation'), false);

  // a Header link from before it was an area (view=header, with or without tab=pages): the Header area, edit
  for (const search of ['?edit&view=header', '?edit&tab=pages&view=header']) {
    browser(`/x/${search}`);
    restoreUi(bridge, live);
    assert.equal(ui.panel, 'header', search);
    assert.equal(ui.mode, 'edit');
    assert.equal(ui.target?.id, 'header');
  }
  // a saved session of the same: panel pages with the Footer open
  browser('/x/?edit');
  sessionStorage.setItem(
    'editor:ui',
    JSON.stringify({ panel: 'pages', mode: 'edit', part: { kind: 'part', id: 'footer', title: 'Footer' } }),
  );
  restoreUi(bridge, live);
  assert.equal(ui.panel, 'footer');
  assert.equal(ui.target?.id, 'footer');
  sessionStorage.setItem('editor:ui', '{}');

  // the Header area's own link: edit, the part open, and the URL says tab=header
  urlNow = browser('/x/?edit&tab=header');
  restoreUi(bridge, live);
  assert.equal(ui.panel, 'header');
  assert.equal(ui.mode, 'edit');
  assert.equal(ui.target?.id, 'header');
  writeUrl();
  assert.equal(urlNow().searchParams.get('tab'), 'header');

  for (const tab of ['areas', 'theme', 'templates', 'animations']) {
    browser(`/x/?edit&tab=${tab}`);
    restoreUi(bridge, live);
    assert.equal(ui.panel, tab);
  }
});

test("a session from before the rename: panel 'settings' and its sections open as site-settings", async () => {
  const urlNow = browser('/x/?edit');
  sessionStorage.setItem(
    'editor:ui',
    JSON.stringify({ panel: 'settings', sections: { 'settings:seo': true, 'text:hero': false } }),
  );
  const { restoreUi, writeUrl } = await import('../src/editor/svelte/persist.js');
  const { ui } = await import('../src/editor/svelte/ui.svelte.js');
  restoreUi(bridge, live);
  assert.equal(ui.panel, 'site-settings');
  assert.deepEqual({ ...ui.sections }, { 'site-settings:seo': true, 'text:hero': false });
  writeUrl();
  assert.equal(urlNow().searchParams.get('tab'), 'site-settings');
});

test('Theme: the open part comes back from the session (the card list if none)', async () => {
  browser('/x/?edit&tab=theme');
  sessionStorage.setItem('editor:ui', JSON.stringify({ panel: 'theme', themeElement: 'typography' }));
  const { restoreUi } = await import('../src/editor/svelte/persist.js');
  const { ui } = await import('../src/editor/svelte/ui.svelte.js');
  restoreUi(bridge, live);
  assert.equal(ui.panel, 'theme');
  assert.equal(ui.themeElement, 'typography');
  sessionStorage.setItem('editor:ui', JSON.stringify({ panel: 'theme', themeElement: '' }));
  restoreUi(bridge, live);
  assert.equal(ui.themeElement, '');
  sessionStorage.setItem('editor:ui', JSON.stringify({ panel: 'theme', themeElement: 'nope' }));
  restoreUi(bridge, live);
  assert.equal(ui.themeElement, '');
});

test("a saved page tab 'element-motion' still opens Sections", async () => {
  browser('/x/?edit&tab=pages');
  sessionStorage.setItem(
    'editor:ui',
    JSON.stringify({
      panel: 'pages',
      pageTab: 'element-motion',
      sections: { 'pagetab:content/en/pages/index/index.json': 'element-motion' },
    }),
  );
  const { restoreUi } = await import('../src/editor/svelte/persist.js');
  const { ui } = await import('../src/editor/svelte/ui.svelte.js');
  restoreUi(bridge, live);
  assert.equal(ui.pageTab, 'sections');
  assert.equal(ui.sections['pagetab:content/en/pages/index/index.json'], 'sections');
});

test("a saved session finds its page by id: the scroll comes back though the page's slug changed", async () => {
  browser('/new/?edit');
  const { restoreUi, restorePlace } = await import('../src/editor/svelte/persist.js');
  const scrolled = [];
  const moved = {
    path: () => '/new/',
    api: { scrollTop: (y) => scrolled.push(y) },
    doc: { querySelector: () => null },
  };
  const here = { current: () => null, routeOf: (path) => (path === '/new/' ? { pid: 'pag-aaaa' } : undefined) };
  const saved = (page) =>
    sessionStorage.setItem('editor:ui', JSON.stringify({ path: '/old/', page, previewY: 240 }));

  saved('pag-aaaa');
  restoreUi(moved, here);
  await restorePlace();
  assert.deepEqual(scrolled, [240]);

  // another page at that path now: not its place
  saved('pag-bbbb');
  restoreUi(moved, here);
  await restorePlace();
  assert.deepEqual(scrolled, [240]);
});
