// A section's background image (src/render/layout/background.js): stored as
// background { image, fit, shade, place, tile }, rendered under its widgets on the published
// page, checked, its defaults left out; and in the editor, the section pop-up's Layout | Style
// tabs (the last one kept) and the Style tab's writes (one render for a new image or fit).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BACKGROUND_DEFAULTS,
  backgroundClass,
  backgroundOf,
  backgroundProblems,
  backgroundVars,
  renderBackground,
  tidyBackground,
  sectionRenderKey,
} from '../src/render/layout/background.js';
import { renderSections, sectionClass, sectionVars } from '../src/render/layout/index.js';
import { omitDefaults, storedDefaults } from '../src/render/defaults.js';
import { createStore } from '../src/editor/store.js';
import { checkContent } from '../src/render/validate.js';
import { setSectionBackground } from '../src/editor/layout-ops.js';
import {
  SIZE_OPTIONS,
  SECTION_TAB_KEY,
  backgroundFields,
  sectionTabOf,
} from '../src/editor/section-style.js';

const read = (f) => readFileSync(f, 'utf8');
const F = 'pages/pag-test.json';
const ctx = { media: {}, images: {}, site: {}, curtains: {} };
const sec = (background, more = {}) => ({ id: 'sec-t001', widgets: [], background, ...more });

test('a section without a background is as before', () => {
  for (const s of [sec(undefined), sec({}), sec({ image: '' }), sec({ size: 'repeat' })]) {
    assert.equal(backgroundOf(s), null);
    assert.equal(backgroundClass(s), '');
    assert.equal(backgroundVars(s), '');
    assert.equal(renderBackground(ctx, s), '');
  }
  const old = { id: 'sec-t001', widgets: [] };
  assert.doesNotMatch(sectionClass(old), /sec--bg/);
  assert.doesNotMatch(sectionVars(old), /--bg-/);
  assert.doesNotMatch(renderSections(ctx, {}, F, [old]), /sec__bg/);
});

test('defaults filled in: cover, shade 50, centre, tile 25; bad values fall back', () => {
  assert.deepEqual(backgroundOf(sec({ image: 'a/01.jpg' })), {
    image: 'a/01.jpg',
    ...BACKGROUND_DEFAULTS,
  });
  assert.deepEqual(BACKGROUND_DEFAULTS, { size: 'cover', shade: 50, place: 'center', tile: 25 });
  const odd = backgroundOf(
    sec({ image: 'a.jpg', size: 'fill', shade: 140, place: 'middle', tile: 1 }),
  );
  assert.deepEqual(odd, { image: 'a.jpg', ...BACKGROUND_DEFAULTS });
});

test('published: an image under the widgets, the veil, classes and variables', () => {
  const s = sec({ image: 'a/01.jpg', shade: 30, place: 'left top' });
  const out = renderSections(ctx, {}, F, [s]);
  // the layer is the section's first child, then its widgets
  assert.match(out, /^<section[^>]* class="sec sec--bg sec--bg-cover"/);
  assert.match(out, /style="[^"]*;--bg-shade:30%;--bg-place:left top"/);
  assert.match(
    out,
    /><div class="sec__bg" aria-hidden="true"><img\s+class="sec__img"\s+src="\/media\/a\/01\.jpg"/,
  );
  assert.match(out, /alt=""/);
  assert.match(out, /<div class="sec__veil"><\/div><\/div><\/section>$/);
  // the page's first section loads its image first; later ones lazily
  assert.match(out, /fetchpriority="high"/);
  const later = renderSections(ctx, {}, F, [sec(undefined, { id: 'sec-t002' }), s]);
  assert.match(later, /loading="lazy"/);
  assert.doesNotMatch(later, /fetchpriority/);
  // contain: the same image, the class says how it fits
  assert.match(
    renderSections(ctx, {}, F, [sec({ image: 'a.jpg', size: 'contain' })]),
    /sec--bg-contain/,
  );
  // with role colors: both classes
  assert.match(
    sectionClass(sec({ image: 'a.jpg' }, { roleColorsName: 'lightest' })),
    /rc-lightest/,
  );
});

test('repeat: tiles as a CSS background, their width a variable', () => {
  const s = sec({ image: 'a/01.jpg', size: 'repeat', tile: 40 });
  const out = renderSections(ctx, {}, F, [s]);
  assert.match(out, /sec--bg-repeat/);
  assert.match(out, /--bg-tile:40%/);
  assert.match(
    out,
    /<div class="sec__tiles" style="background-image:url\(&quot;\/media\/a\/01\.jpg&quot;\)"><\/div>/,
  );
  assert.doesNotMatch(out, /<img/);
  // the tile is only a variable when repeating
  assert.doesNotMatch(backgroundVars(sec({ image: 'a.jpg', tile: 40 })), /--bg-tile/);
});

test('site CSS: the veil is color-mix of the role Background, never opacity; under the widgets', () => {
  const css = read('src/client/styles/_layout.scss');
  const veil = css.match(/\.sec__veil \{[^}]*\}/)[0];
  assert.match(
    veil,
    /background: color-mix\(in srgb, var\(--color-background\) var\(--bg-shade, 50%\), transparent\);/,
  );
  const block = css.slice(css.indexOf('.sec--bg {'), css.indexOf('.sec__veil'));
  assert.doesNotMatch(block + veil, /opacity/);
  assert.match(css, /\.sec__bg \{[^}]*z-index: -1;/);
  assert.match(css, /\.sec--bg \{[^}]*isolation: isolate;/);
  assert.match(css, /\.sec--bg-contain \.sec__img \{[^}]*object-fit: contain;/);
  assert.match(css, /\.sec__tiles \{[^}]*background-size: var\(--bg-tile, 25%\) auto;/);
});

test('checked: shape, fit names, ranges, a tile only when repeating', () => {
  assert.deepEqual(backgroundProblems(undefined), []);
  assert.deepEqual(backgroundProblems({ image: 'a.jpg', size: 'repeat', shade: 0, tile: 100 }), []);
  const p = (b) => backgroundProblems(b).join('\n');
  assert.match(p('x'), /must be an object/);
  assert.match(p({ image: '' }), /"background\.image" must be an image/);
  assert.match(
    p({ image: 'a.jpg', size: 'fill' }),
    /"background\.size" must be cover, contain, repeat/,
  );
  assert.match(
    p({ image: 'a.jpg', shade: 101 }),
    /"background\.shade" must be a number from 0 to 100/,
  );
  assert.match(p({ image: 'a.jpg', place: 'middle' }), /"background\.place" must be one of/);
  assert.match(p({ image: 'a.jpg', tile: 4, size: 'repeat' }), /from 5 to 100/);
  assert.match(p({ image: 'a.jpg', tile: 30 }), /left out unless "size" is "repeat"/);
  assert.match(p({ image: 'a.jpg', photo: 'b.jpg' }), /not "photo"/);
});

test('defaults are left out on save, and reported when stored', () => {
  const data = {
    version: 1,
    kind: 'page',
    id: 'pag-t001',
    sections: [
      sec({ image: 'a.jpg', size: 'cover', shade: 50, place: 'center', tile: 25 }),
      sec({ image: '' }, { id: 'sec-t002' }),
      sec({ image: 'b.jpg', size: 'repeat', shade: 20, tile: 25 }, { id: 'sec-t003' }),
    ],
  };
  const saved = omitDefaults(F, data);
  assert.deepEqual(saved.sections[0].background, { image: 'a.jpg' });
  assert.equal('background' in saved.sections[1], false);
  assert.deepEqual(saved.sections[2].background, { image: 'b.jpg', size: 'repeat', shade: 20 });
  const found = storedDefaults(F, data).join('\n');
  assert.match(found, /section 1: "background.size" is the default \("cover"\)/);
  assert.match(found, /section 3: "background\.tile" is the default \(25\)/);
  const s = { background: { image: 'a.jpg', tile: 40 } };
  tidyBackground(s);
  assert.deepEqual(s.background, { image: 'a.jpg' });
});

test('the Style tab: a new image or fit renders the section, a slider or place does not', () => {
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-t001', sections: [sec(undefined)] } });
  const seen = [];
  store.on((e) => seen.push(!!e.structure));
  const bg = () => store.current[F].sections[0].background;
  setSectionBackground(store, F, 0, { image: 'a.jpg' });
  assert.deepEqual(bg(), { image: 'a.jpg' });
  setSectionBackground(store, F, 0, { shade: 70 }, 'k');
  setSectionBackground(store, F, 0, { place: 'left top' });
  setSectionBackground(store, F, 0, { size: 'repeat' });
  setSectionBackground(store, F, 0, { tile: 40 }, 't');
  assert.deepEqual(bg(), { image: 'a.jpg', shade: 70, place: 'left top', size: 'repeat', tile: 40 });
  // back to cover: the default is left out, and the tile with it
  setSectionBackground(store, F, 0, { size: 'cover' });
  assert.deepEqual(bg(), { image: 'a.jpg', shade: 70, place: 'left top' });
  setSectionBackground(store, F, 0, { shade: 50 });
  assert.deepEqual(bg(), { image: 'a.jpg', place: 'left top' });
  assert.deepEqual(seen, [true, false, false, true, false, true, false]);
  // the image removed: the whole background goes (the section is as before)
  setSectionBackground(store, F, 0, { image: undefined });
  assert.equal('background' in store.current[F].sections[0], false);
  assert.equal(seen.at(-1), true);
  store.undo();
  assert.deepEqual(bg(), { image: 'a.jpg', place: 'left top' });
});

test('the Style tab shows Fit, Shade and Place only with an image; Tile only for Repeat', () => {
  assert.equal(backgroundFields(sec(undefined)).showFields, false);
  const b = backgroundFields(sec({ image: 'a.jpg' }));
  assert.equal(b.showFields, true);
  assert.equal(b.showTile, false);
  assert.equal(b.shade, 50);
  assert.equal(b.place, 'center');
  assert.equal(backgroundFields(sec({ image: 'a.jpg', size: 'repeat' })).showTile, true);
  assert.equal(backgroundFields(sec({ image: 'a.jpg', size: 'repeat' })).tile, 25);
  assert.deepEqual(SIZE_OPTIONS, [
    ['cover', 'Cover'],
    ['contain', 'Contain'],
    ['repeat', 'Repeat'],
  ]);
});

test('the pop-up: Layout | Style tabs, the last one kept for every section', () => {
  assert.equal(sectionTabOf({}), 'layout');
  assert.equal(sectionTabOf({ [SECTION_TAB_KEY]: 'style' }), 'style');
  assert.equal(sectionTabOf({ [SECTION_TAB_KEY]: 'motion' }), 'layout');
  const pop = read('src/editor/svelte/sections/SectionPopup.svelte');
  assert.match(pop, /<Tabs[\s\S]*tabs=\{SECTION_TABS\}[\s\S]*onpick=\{pickTab\}/);
  assert.match(pop, /const pickTab = \(v\) => \(ui\.sections\[SECTION_TAB_KEY\] = v\);/);
  assert.match(pop, /<SectionSettings \{live\} \{bridge\} \{file\} \{at\} \{sections\} \/>/);
  assert.match(pop, /<SectionStyle \{live\} \{file\} \{at\} \{sections\} \/>/);
  // both panes in one cell (no jump on a switch), hidden without opacity
  assert.match(pop, /\.section-popup__pane \{\s*grid-area: 1 \/ 1;/);
  assert.doesNotMatch(pop.split('<style')[1], /opacity/);
});

test('the preview: a new image or fit renders the section again (layout-sync renderKeyOf)', () => {
  // a new size changes what the section renders (its class / tiles), a shade does not
  const s = (background) => ({ id: 'sec-x', background, widgets: [] });
  const base = { image: 'a.jpg', size: 'cover' };
  assert.notEqual(sectionRenderKey(s(base)), sectionRenderKey(s({ ...base, size: 'repeat' })));
  assert.equal(sectionRenderKey(s(base)), sectionRenderKey(s({ ...base, shade: 10 })));
});

test('#19: a background\'s "size" is cover, contain or repeat; check refuses the old "fit" key', () => {
  const page = (background) => ({
    version: 1,
    kind: 'page',
    id: 'pag-t001',
    sections: [sec(background)],
  });
  for (const size of ['contain', 'repeat'])
    assert.deepEqual(checkContent(F, page({ image: 'a.jpg', size })), [], size);
  const old = checkContent(F, page({ image: 'a.jpg', fit: 'contain' })).join('\n');
  assert.match(old, /"background\.fit" is now "background\.size"/);
  // the old key is refused even next to the new one
  assert.match(
    checkContent(F, page({ image: 'a.jpg', size: 'contain', fit: 'contain' })).join('\n'),
    /"background\.fit" is now "background\.size"/,
  );
  assert.equal(backgroundClass(sec({ image: 'a.jpg', size: 'contain' })), ' sec--bg sec--bg-contain');
});
