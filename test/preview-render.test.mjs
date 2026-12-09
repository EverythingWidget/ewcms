// The editor's own section render (src/editor/preview-render.js, issue #15 phases 3 and 4):
// adding a widget shows it with no request to the dev server, and a newly uploaded image shows
// at once from its local copy while its section is swapped only once its sizes (srcset) exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { createLocalDataLayer } from '../src/editor/server/local-data-layer.mjs';
import { createStore } from '../src/editor/store.js';
import { markRendered, syncLayout } from '../src/editor/layout-sync.js';
import { addWidget } from '../src/editor/layout-ops.js';
import { previewHtml, renderPreview } from '../src/editor/preview-render.js';
import { SITE_A } from './fixtures/index.mjs';

globalThis.CSS ??= { escape: (s) => String(s) };
const F = 'pages/pag-boha.json';

function preview() {
  const loaded = createLocalDataLayer(SITE_A).load();
  const store = createStore();
  store.load(loaded.files);
  const media = { manifest: loaded.media, images: loaded.images, busy: {} };
  const ids = store.current[F].sections.map((s) => s.id);
  const { html } = previewHtml(store, media, { path: '/', file: F, ids });
  const { document } = parseHTML(
    `<html><body><main data-router-view data-page-file="${F}">${ids.map((id) => html[id]).join('')}</main></body></html>`,
  );
  const root = document.querySelector('main');
  markRendered(document, store, root);
  const render = () => {
    const stale = [...syncLayout(document, store, { structure: true, root, href: () => '#' })];
    return stale.length
      ? renderPreview({ doc: document, store, media, root, path: '/', ids: stale })
      : null;
  };
  return { document, root, store, media, loaded, render };
}

test('adding a Button shows it in the preview with no request to the dev server', () => {
  const p = preview();
  const was = globalThis.fetch;
  let asked = 0;
  globalThis.fetch = () => {
    asked++;
    throw new Error('no request expected');
  };
  try {
    const before = p.root.querySelectorAll('[data-widget]').length;
    addWidget(p.store, F, 0, 'button');
    const id = p.store.current[F].sections[0].widgets.at(-1).id;
    assert.deepEqual(p.render(), { swapped: 'sections' });
    assert.ok(p.root.querySelector(`[data-widget="${id}"]`));
    assert.equal(p.root.querySelectorAll('[data-widget]').length, before + 1);
    assert.equal(asked, 0);
  } finally {
    globalThis.fetch = was;
  }
});

test('the swap and its remount run while the scroll is held (F24)', () => {
  const p = preview();
  const win = {
    scrollY: 640,
    scrollTo(_x, y) {
      this.scrollY = y;
    },
  };
  Object.defineProperty(p.document, 'defaultView', { value: win });
  addWidget(p.store, F, 0, 'button');
  const stale = [
    ...syncLayout(p.document, p.store, { structure: true, root: p.root, href: () => '#' }),
  ];
  let held = null;
  const r = renderPreview({
    doc: p.document,
    store: p.store,
    media: p.media,
    root: p.root,
    path: '/',
    ids: stale,
    swapped: (kind) => {
      held = p.document.documentElement.style.overflowAnchor;
      win.scrollY = 0;
      return kind;
    },
  });
  assert.deepEqual(r, { swapped: 'sections' });
  assert.equal(held, 'none');
  assert.equal(win.scrollY, 640);
});

test('a new image: shown from its upload at once, its section swapped only once it has a srcset', () => {
  const p = preview();
  const sized = Object.entries(p.media.manifest).filter(([, m]) => m.srcset?.length > 1);
  const [[old], [next, nextSizes]] = sized;
  const at = 0;
  addWidget(p.store, F, at, 'image');
  const w = p.store.current[F].sections[at].widgets.at(-1);
  const j = p.store.current[F].sections[at].widgets.length - 1;
  const pick = (src) =>
    p.store.set(F, `/sections/${at}/widgets/${j}/src`, src, { source: 'panel', key: 'src' });
  pick(old);
  p.render();
  const img = () => p.root.querySelector(`[data-widget="${w.id}"] img`);
  assert.ok(img().getAttribute('srcset'));

  const manifest = p.media.manifest;
  p.media.manifest = Object.fromEntries(Object.entries(manifest).filter(([k]) => k !== next));
  p.media.busy = { [next]: 'blob:upload-1' };
  const section = p.root.querySelector(`[data-sec="${p.store.current[F].sections[at].id}"]`);
  pick(next);
  assert.deepEqual(p.render(), { held: true });
  assert.equal(p.root.querySelector(`[data-sec="${section.dataset.sec}"]`), section, 'not swapped');
  assert.equal(img().getAttribute('src'), 'blob:upload-1');
  assert.equal(img().getAttribute('srcset'), null);
  const spinners = () => p.root.querySelectorAll('.busy--preview');
  // every preview image showing the busy upload gets the spinner, and only those
  const busyImgs = [...p.root.querySelectorAll('img[data-edit-type="image"]')].filter(
    (i) => i.getAttribute('src') === 'blob:upload-1',
  );
  assert.ok(busyImgs.length >= 1);
  assert.equal(spinners().length, busyImgs.length, 'the busy spinner over each busy image');
  for (const o of spinners()) assert.ok(busyImgs.includes(o.parentElement.querySelector('img')));

  p.media.manifest = manifest;
  p.media.busy = {};
  const r = renderPreview({
    doc: p.document,
    store: p.store,
    media: p.media,
    root: p.root,
    path: '/',
    ids: [section.dataset.sec],
  });
  assert.deepEqual(r, { swapped: 'sections' });
  assert.notEqual(p.root.querySelector(`[data-sec="${section.dataset.sec}"]`), section);
  assert.equal(spinners().length, 0, 'the spinner goes once the sizes exist');
  assert.match(img().getAttribute('srcset'), new RegExp(`^${nextSizes.srcset[0].url} `));
});
