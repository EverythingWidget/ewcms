// The Hero widget: its Style, the longest word, its widget area, an empty Hero rendering.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { longestWord, hero, HERO_STYLES } from '../src/widgets/hero/index.js';
import { propertyTypeOf } from '../src/render/layout/bindings.js';
import { createStore } from '../src/editor/store.js';
import { addSection, addWidget } from '../src/editor/layout-ops.js';
import { editorRender } from './helpers/editor-render.mjs';

const ctx = { site: { name: 'Site' }, media: {}, strings: {}, lang: 'en' };
const widget = { ed: () => '' };
const images = [
  { src: '', x: 1, y: 1, w: 10 },
  { src: 'a/one.jpg', x: 10, y: 10, w: 16, depth: 1 },
  { src: 'a/two.jpg', x: 50, y: 20, w: 16, depth: 1 },
];
const out = (s) => hero.render({ title: 'Noor', images, ...s }, ctx, widget);
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const SITE_A = path.join(path.dirname(fileURLToPath(import.meta.url)), './fixtures/site-a');

test('longestWord: characters in the longest word (accents count once)', () => {
  assert.equal(longestWord('Onafhankelijke Tesla-garage in België'), 14);
  assert.equal(longestWord('Eeliya Rasta'), 6);
  assert.equal(longestWord('België'), 6);
  assert.equal(longestWord(''), 1);
});

test('the Style field: a button group, scattered when unset, nothing to bind', () => {
  const f = hero.settings[0];
  assert.deepEqual([f.key, f.type, f.unset], ['style', 'seg', 'scattered']);
  assert.deepEqual(
    HERO_STYLES.map(([v]) => v),
    ['beside', 'behind', 'scattered'],
  );
  assert.equal(hero.settings[1].key, 'title'); // its own row, above Name
  assert.equal(propertyTypeOf(f), null);
  assert.equal(hero.defaults.style, 'scattered');
});

test('unset or unknown: the scattered hero as before', () => {
  for (const s of [{}, { style: 'nope' }, { style: 'scattered' }]) {
    const h = out(s);
    assert.match(h, /class="hero hero--scattered"/);
    assert.equal((h.match(/class="scatter /g) || []).length, 2);
    assert.doesNotMatch(h, /hero__image"/);
  }
});

test('beside / behind: the first image with a file, alone, no scatter', () => {
  for (const look of ['beside', 'behind']) {
    const h = out({ style: look });
    assert.match(h, new RegExp(`class="hero hero--${look}"`));
    assert.match(h, /class="hero__image"/);
    assert.match(h, /one/);
    assert.doesNotMatch(h, /two|scatter/);
  }
  assert.doesNotMatch(hero.render({ style: 'beside', images: [] }, ctx, widget), /hero__image"/);
});

test('an unfilled Hero renders in the preview; no path is a plain error', () => {
  const file = 'pages/pag-lyos.json';
  const data = JSON.parse(read('test/fixtures/site-a/content/en/pages/pag-lyos.json'));
  const store = createStore();
  store.load({ [file]: data });
  addSection(store, file);
  const at = store.current[file].sections.length - 1;
  addWidget(store, file, at, 'hero');
  const s = store.current[file].sections[at];
  const r = editorRender(SITE_A, { path: '/about/', file, data: store.current[file], ids: [s.id] });
  assert.equal(r.error, undefined);
  assert.match(r.html[s.id], /class="hero hero--scattered"/);
  const none = editorRender(SITE_A, { path: null, file, data: store.current[file], ids: [s.id] });
  assert.equal(none.error, 'No page path');
  // (the editor doesn't ask while the preview has no page, reloading: preview-sync.test.mjs)
});
