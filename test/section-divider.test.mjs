import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { renderSections } from '../src/render/layout/index.js';
import { phoneRepeatsOf } from '../src/render/layout/divider.js';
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

test('a section with a wave divider shapes the edge before the next section; without one it stays straight', () => {
  const plain = renderSections(ctx, {}, F, [sec('sec-aaaa'), sec('sec-bbbb')]);
  assert.doesNotMatch(plain, /sec--under-divider/);
  const out = sectionsOf(
    renderSections(ctx, {}, F, [sec('sec-aaaa', { divider: { shape: 'wave' } }), sec('sec-bbbb')]),
  );
  assert.doesNotMatch(out[0], /sec--under-divider/);
  assert.match(out[1], /sec--under-divider/);
  assert.match(out[1], /--divider-h:3;/);
  const straightBelow = sectionsOf(
    renderSections(ctx, {}, F, [sec('sec-aaaa'), sec('sec-bbbb', { divider: { shape: 'wave' } })]),
  );
  assert.doesNotMatch(straightBelow[1], /sec--under-divider/);
});

test('a hidden section between does not take the divider: the next shown section does', () => {
  const out = sectionsOf(
    renderSections(ctx, {}, F, [
      sec('sec-aaaa', { divider: { shape: 'curve' } }),
      sec('sec-bbbb', { enabled: false }),
      sec('sec-cccc'),
    ]),
  );
  assert.equal(out.length, 2);
  assert.match(out[1], /sec--under-divider/);
});

test('phone uses half the desktop repeats, rounded, at least 1', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(phoneRepeatsOf), [1, 1, 2, 2, 3, 3, 4]);
  const maskOf = (repeats) => {
    const out = sectionsOf(
      renderSections(ctx, {}, F, [
        sec('sec-aaaa', { divider: { shape: 'wave', repeats } }),
        sec('sec-bbbb'),
      ]),
    )[1];
    return out.match(/--divider-mask-phone:(url\([^)]*\))/)[1];
  };
  const desktopOf = (repeats) =>
    sectionsOf(
      renderSections(ctx, {}, F, [
        sec('sec-aaaa', { divider: { shape: 'wave', repeats } }),
        sec('sec-bbbb'),
      ]),
    )[1].match(/--divider-mask:(url\([^)]*\))/)[1];
  assert.equal(maskOf(6), desktopOf(3));
  assert.equal(maskOf(5), desktopOf(3));
  assert.equal(maskOf(1), desktopOf(1));
  assert.notEqual(maskOf(6), desktopOf(6));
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
let SectionStyle;
let createLive;
before(async () => {
  ({
    Component: SectionStyle,
    mount,
    unmount,
    flushSync,
  } = await load('sections/SectionStyle.svelte'));
  ({ createLive } = await loadModuleLive());
});
async function loadModuleLive() {
  const { loadModule } = await import('./helpers/dom.mjs');
  return loadModule('state/live.svelte.js');
}
after(cleanup);

test('the Style tab shows Section divider under Background image; Height and Repeats only after a shape', () => {
  const store = createStore();
  const sections = [sec('sec-aaaa')];
  store.load({ [F]: page(sections) });
  const live = createLive(store);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(SectionStyle, {
    target,
    props: { live, file: F, at: 0, sections: live.current(F).sections },
  });
  flushSync();
  const text = target.textContent;
  assert.ok(text.indexOf('Background image') < text.indexOf('Section divider'));
  const labels = () =>
    [...target.querySelectorAll('.field__label')].map((el) => el.textContent.trim());
  assert.ok(labels().includes('Shape'));
  assert.ok(!labels().includes('Height (rows)'));
  assert.ok(!labels().includes('Repeats'));
  unmount(app);

  const withShape = [sec('sec-aaaa', { divider: { shape: 'wave' } })];
  store.load({ [F]: page(withShape) });
  const live2 = createLive(store);
  const app2 = mount(SectionStyle, {
    target,
    props: { live: live2, file: F, at: 0, sections: live2.current(F).sections },
  });
  flushSync();
  const labels2 = [...target.querySelectorAll('.field__label')].map((el) => el.textContent.trim());
  assert.ok(labels2.includes('Height (rows)'));
  assert.ok(labels2.includes('Repeats'));
  unmount(app2);
  target.remove();
});
