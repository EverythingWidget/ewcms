// #145: one keystroke on a long page copies the page file a small fixed number of times (live
// shares one copy of a file per version), and a text-only edit doesn't rebuild the routes for the
// page curtains. Counts copies and route builds, not time.
import { test, mock } from 'bun:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { createStore } from '../src/editor/store.js';

let routesBuilt = 0;
const realRoutes = { ...(await import('../src/render/routes.js')) };
mock.module('../src/render/routes.js', () => ({
  ...realRoutes,
  getRoutes: (...a) => (routesBuilt++, realRoutes.getRoutes(...a)),
}));
const { createLive } = await import('../src/editor/svelte/state/live.svelte.js');
const { createPreviewSync } = await import('../src/editor/preview-sync.js');
const { createTargetNav } = await import('../src/editor/target-nav.js');
const { createSaveFlow } = await import('../src/editor/save-flow.js');
const fakes = await import('./helpers/editor-fakes.mjs');

const F = 'pages/pag-t145.json';
const page = () => ({
  version: 1,
  kind: 'page',
  id: 'pag-t145',
  sections: Array.from({ length: 40 }, (_, i) => ({
    id: 'sec-' + i,
    widgets: [
      { id: 'wdg-' + i, type: 'text', body: [{ style: 'paragraph', text: [{ t: 'Text ' + i }] }] },
    ],
  })),
});

function copiesOf(target, fn) {
  const real = JSON.stringify;
  let n = 0;
  JSON.stringify = function (v, ...a) {
    if (v === target) n++;
    return real.call(this, v, ...a);
  };
  try {
    fn();
  } finally {
    JSON.stringify = real;
  }
  return n;
}

test('live.current and live.base: one copy of a file per version, a new one after a change', () => {
  const store = createStore();
  store.load({ [F]: page() });
  const live = createLive(store);
  const a = live.current(F);
  assert.equal(live.current(F), a);
  assert.notEqual(a, store.current[F]);
  assert.deepEqual(a, store.current[F]);
  const b = live.base(F);
  assert.equal(live.base(F), b);
  store.set(F, '/sections/0/widgets/0/body/0/text/0/t', 'Changed');
  const c = live.current(F);
  assert.notEqual(c, a);
  assert.equal(c.sections[0].widgets[0].body[0].text[0].t, 'Changed');
});

test('one keystroke on a 40-section page: the sections list and its cards copy the page a few times', () => {
  const store = createStore();
  store.load({ [F]: page() });
  const live = createLive(store);
  // what SectionsList reads, then what each of the 40 cards reads when not given its section,
  // and the list and cards again as other panels do
  const n = copiesOf(store.current[F], () => {
    store.set(F, '/sections/3/widgets/0/body/0/text/0/t', 'Typed');
    const sections = live.current(F).sections;
    for (let at = 0; at < sections.length; at++) live.current(F).sections[at];
    live.current(F);
    live.base(F);
  });
  assert.ok(n <= 3, 'the page copied ' + n + ' times');
});

test('a text-only edit does not rebuild the routes for the curtains; a transition edit does', async () => {
  globalThis.CSS ??= { escape: (s) => String(s) };
  const { window, document } = parseHTML('<!doctype html><html><body></body></html>');
  const store = createStore();
  const live = createLive(store);
  store.load({
    [F]: page(),
    'routes.json': { version: 1, pages: [{ id: 'pag-t145', path: '/' }] },
  });
  const bridge = fakes.fakeBridge({ doc: document, path: '/' });
  const curtains = [];
  bridge.api = { ...(bridge.api || {}), setPageCurtains: (m) => curtains.push(m) };
  const overlay = fakes.fakeOverlay();
  const nav = createTargetNav({
    store,
    live,
    bridge,
    overlay,
    saveFlow: createSaveFlow({
      store,
      live,
      data: fakes.fakeData(),
      storage: fakes.memoryStorage(),
      win: { addEventListener() {} },
      origin: 'http://test',
    }),
    startPath: () => '/',
  });
  createPreviewSync({
    store,
    live,
    bridge,
    overlay,
    pointer: fakes.fakePointer(),
    ready: fakes.fakeReady(),
    nav,
    fonts: '',
    sendDraft: async () => {},
    draftDelay: 0,
  });
  bridge.emit('connect');
  routesBuilt = 0;
  const el = document.createElement('div');
  el.contentEditable = 'true';
  store.set(F, '/sections/3/widgets/0/body/0/text/0/t', 'Typed', { key: 'text:b', source: el });
  assert.equal(routesBuilt, 0, 'routes built ' + routesBuilt + ' times for a text edit');
  store.set(F, '/transition', 'fade');
  assert.ok(routesBuilt > 0, 'a transition edit works the routes out again');
  void window;
});
