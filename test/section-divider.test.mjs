import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { renderSections } from '../src/render/layout/index.js';
import { dividerPath, phoneRepeatsOf } from '../src/render/layout/divider.js';
import { checkContent } from '../src/render/validate.js';
import { createStore } from '../src/editor/store.js';
import { setSectionDivider } from '../src/editor/layout-ops.js';
import { cleanup, document, load } from './helpers/dom.mjs';

const F = 'pages/pag-t001.json';
const ctx = { media: {}, images: {}, site: {}, curtains: {} };
const sec = (id, more = {}) => ({ id, widgets: [], ...more });
const page = (sections) => ({ version: 1, kind: 'page', id: 'pag-t001', sections });
const sectionsOf = (html) =>
  html
    .split('<section')
    .slice(1)
    .map((s) => '<section' + s.split('</section>')[0]);

test('ewcms check accepts a valid divider and rejects bad ones', () => {
  assert.deepEqual(checkContent(F, page([sec('sec-aaaa', { divider: { shape: 'wave' } })])), []);
  assert.deepEqual(
    checkContent(
      F,
      page([
        sec('sec-aaaa', { divider: { shape: 'slant', height: 2, repeats: 4 } }),
        sec('sec-bbbb'),
      ]),
    ),
    [],
  );
  const problems = (divider) => checkContent(F, page([sec('sec-aaaa', { divider })])).join('\n');
  assert.match(problems({ shape: 'zigzag' }), /"divider\.shape" must be one of/);
  assert.match(problems({ shape: 'wave', height: 0 }), /"divider\.height" must be a whole number/);
  assert.match(
    problems({ shape: 'wave', repeats: 0 }),
    /"divider\.repeats" must be a whole number/,
  );
  assert.match(
    problems({ shape: 'wave', repeats: 2.5 }),
    /"divider\.repeats" must be a whole number/,
  );
  assert.match(problems({ shape: 'wave', color: 'red' }), /"color" is not a divider key/);
  assert.match(problems({ height: 2 }), /"divider\.shape" must be/);
  const ref = checkContent(
    F,
    page([{ id: 'sec-aaaa', synced: 'sy-aaaa', divider: { shape: 'wave' } }]),
  );
  assert.match(ref.join('\n'), /"divider" must be left out/);
});

test('a section with a divider draws the shape on itself and the next section goes behind it', () => {
  const out = sectionsOf(
    renderSections(ctx, {}, F, [sec('sec-aaaa', { divider: { shape: 'wave' } }), sec('sec-bbbb')]),
  );
  assert.match(out[0], /--divider-mask:url/);
  assert.match(out[0], /--divider-h:3;/);
  assert.match(out[1], /--under-divider-h:3;/);
  assert.doesNotMatch(out[1], /--divider-mask/);
});

test('the section keeps its content rows and space below when it gets a divider', () => {
  const plain = sectionsOf(renderSections(ctx, {}, F, [sec('sec-aaaa', { spaceBelow: 2 })]))[0];
  const shaped = sectionsOf(
    renderSections(ctx, {}, F, [
      sec('sec-aaaa', { spaceBelow: 2, divider: { shape: 'wave', height: 4 } }),
    ]),
  )[0];
  const vars = (html) =>
    html
      .match(/style="([^"]*)"/)[1]
      .split(';')
      .filter((v) => !v.startsWith('--divider'));
  assert.deepEqual(vars(shaped), vars(plain));
  assert.match(shaped, /--divider-h:4;/);
});

test('a hidden section between does not go behind the divider: the next shown section does', () => {
  const out = sectionsOf(
    renderSections(ctx, {}, F, [
      sec('sec-aaaa', { divider: { shape: 'curve' } }),
      sec('sec-bbbb', { enabled: false }),
      sec('sec-cccc'),
    ]),
  );
  assert.equal(out.length, 2);
  assert.match(out[0], /--divider-mask:url/);
  assert.match(out[1], /--under-divider-h:/);
});

test('the last shown section, with no section after it, still draws its divider', () => {
  const only = sectionsOf(
    renderSections(ctx, {}, F, [sec('sec-aaaa', { divider: { shape: 'wave' } })]),
  );
  assert.equal(only.length, 1);
  assert.match(only[0], /--divider-mask:url/);
  const last = sectionsOf(
    renderSections(ctx, {}, F, [
      sec('sec-aaaa'),
      sec('sec-bbbb', { divider: { shape: 'slant' } }),
      sec('sec-cccc', { enabled: false }),
    ]),
  );
  assert.match(last[1], /--divider-mask:url/);
});

test('a wave path uses curves, not a polyline of straight segments', () => {
  const { d } = dividerPath('wave', 3);
  assert.match(d, /C/);
  assert.doesNotMatch(d.split(' L')[0], /L/);
  const out = sectionsOf(
    renderSections(ctx, {}, F, [sec('sec-aaaa', { divider: { shape: 'wave' } })]),
  )[0];
  const svg = decodeURIComponent(
    out.match(/--divider-mask:url\(data:image\/svg\+xml,([^)]*)\)/)[1],
  );
  assert.match(svg, /C/);
});

test('slant with repeats 6 draws 6 slopes, each starting from the top', () => {
  const { d } = dividerPath('slant', 6);
  const slopes = [...d.matchAll(/L(\d+) 0 L(\d+) 100/g)];
  assert.equal(slopes.length, 6);
  assert.deepEqual(
    slopes.map((m) => [Number(m[1]), Number(m[2])]),
    [0, 1, 2, 3, 4, 5].map((k) => [k * 100, (k + 1) * 100]),
  );
});

test('phone uses half the desktop repeats, rounded, at least 1', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(phoneRepeatsOf), [1, 1, 2, 2, 3, 3, 4]);
  const masks = (repeats) => {
    const out = sectionsOf(
      renderSections(ctx, {}, F, [sec('sec-aaaa', { divider: { shape: 'wave', repeats } })]),
    )[0];
    return {
      phone: out.match(/--divider-mask-phone:(url\([^)]*\))/)[1],
      desktop: out.match(/--divider-mask:(url\([^)]*\))/)[1],
    };
  };
  assert.equal(masks(6).phone, masks(3).desktop);
  assert.equal(masks(5).phone, masks(3).desktop);
  assert.equal(masks(1).phone, masks(1).desktop);
  assert.notEqual(masks(6).phone, masks(6).desktop);
});

test('saving: picking a shape stores divider, None removes it, defaults are left out', () => {
  const store = createStore();
  store.load({ [F]: page([sec('sec-aaaa')]) });
  const divider = () => store.get(F, '/sections/0/divider');
  setSectionDivider(store, F, 0, { shape: 'wave' });
  assert.deepEqual(divider(), { shape: 'wave' });
  setSectionDivider(store, F, 0, { height: 5 });
  assert.deepEqual(divider(), { shape: 'wave', height: 5 });
  setSectionDivider(store, F, 0, { height: 3, repeats: 6 });
  assert.deepEqual(divider(), { shape: 'wave' });
  setSectionDivider(store, F, 0, { shape: undefined });
  assert.equal(divider(), undefined);
  assert.deepEqual(checkContent(F, store.get(F, '')), []);
});

let mount;
let unmount;
let flushSync;
let SectionDivider;
let SectionStyle;
let createLive;
before(async () => {
  ({ mount, unmount, flushSync } = await load('sections/SectionDivider.svelte'));
  ({ Component: SectionDivider } = await load('sections/SectionDivider.svelte'));
  ({ Component: SectionStyle } = await load('sections/SectionStyle.svelte'));
  ({ createLive } = await loadModuleLive());
});
async function loadModuleLive() {
  const { loadModule } = await import('./helpers/dom.mjs');
  return loadModule('state/live.svelte.js');
}
after(cleanup);

const labelsOf = (target) =>
  [...target.querySelectorAll('.field__label')].map((el) => el.textContent.trim());

test('the section popup has a Divider tab with the shape tiles; Height and Repeats only after a shape', async () => {
  const { SECTION_TABS } = await import('../src/editor/section-style.js');
  assert.deepEqual(
    SECTION_TABS.map(([, label]) => label),
    ['Layout', 'Style', 'Divider'],
  );
  const store = createStore();
  store.load({ [F]: page([sec('sec-aaaa')]) });
  const live = createLive(store);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(SectionDivider, {
    target,
    props: { live, file: F, at: 0, sections: live.current(F).sections },
  });
  flushSync();
  const tiles = [...target.querySelectorAll('[role="radio"]')].map((el) => el.textContent.trim());
  assert.deepEqual(tiles, [
    'None',
    'Wave',
    'Curve',
    'Slant',
    'Scallop',
    'Jagged',
    'Pointed',
    'Rounded',
  ]);
  assert.ok(labelsOf(target).includes('Shape'));
  assert.ok(!labelsOf(target).includes('Height (rows)'));
  assert.ok(!labelsOf(target).includes('Repeats'));
  unmount(app);

  store.load({ [F]: page([sec('sec-aaaa', { divider: { shape: 'wave' } })]) });
  const live2 = createLive(store);
  const app2 = mount(SectionDivider, {
    target,
    props: { live: live2, file: F, at: 0, sections: live2.current(F).sections },
  });
  flushSync();
  assert.ok(labelsOf(target).includes('Height (rows)'));
  assert.ok(labelsOf(target).includes('Repeats'));
  const picked = [...target.querySelectorAll('[role="radio"][aria-checked="true"]')].map((el) =>
    el.textContent.trim(),
  );
  assert.deepEqual(picked, ['Wave']);
  unmount(app2);
  target.remove();
});

test('the Style tab ends at the background and has no divider fields', () => {
  const store = createStore();
  store.load({ [F]: page([sec('sec-aaaa', { divider: { shape: 'wave' } })]) });
  const live = createLive(store);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(SectionStyle, {
    target,
    props: { live, file: F, at: 0, sections: live.current(F).sections },
  });
  flushSync();
  assert.ok(target.textContent.includes('Background image'));
  assert.ok(!labelsOf(target).includes('Shape'));
  assert.ok(!labelsOf(target).includes('Height (rows)'));
  unmount(app);
  target.remove();
});
