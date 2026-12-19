import { test } from 'node:test';
import assert from 'node:assert/strict';
import { curtainFor, curtainMode, pageMode, curtainForMode, PAGE_MODES } from '../../src/client/anim/curtain.js';
import { checkContent } from '../../src/render/check/validate.js';
import { createStore } from '../../src/editor/store.js';
import { setCurtainMode } from '../../src/editor/svelte/animations/entrance-curtain.js';

const site = { label: true, in: { duration: 0.3, ease: 'power4.out' }, total: 1.1 };

test('page entrance: the site curtain or none; its timing is the site curtain alone', () => {
  assert.equal(curtainMode(undefined), 'global');
  assert.equal(curtainMode({ curtain: 'off' }), 'off');
  assert.equal(curtainFor(undefined, site), site);
  assert.equal(curtainFor({ curtain: 'off' }, site), null);
});

test('page entrance: validation and the editor modes', () => {
  const F = 'pages/pag-xpage.json';
  const of = (transition) =>
    checkContent(F, { version: 1, kind: 'page', id: 'pag-xxxx', transition });
  assert.deepEqual(of({ curtain: 'off' }), []);
  assert.equal(of({ curtain: 'global', overrides: { total: 2 } }).length, 1);
  assert.equal(of({ mode: 'custom' }).length, 1);
  assert.equal(of({ curtain: 'off', overrides: {} }).length, 1);
  const store = createStore();
  store.load({ [F]: { version: 1, kind: 'page', id: 'pag-xxxx' } });
  const page = { file: F, ptr: '/transition' };
  setCurtainMode(store, page, 'off');
  assert.deepEqual(store.current[F].transition, { curtain: 'off' });
  setCurtainMode(store, page, 'global');
  assert.ok(!('transition' in store.current[F]));
});


test('#219: omitted page mode is the curtain when one is configured, else the fade', () => {
  assert.equal(pageMode(undefined), 'fade');
  assert.equal(pageMode({ leave: {}, enter: {} }), 'fade');
  assert.equal(pageMode({ curtain: false }), 'fade');
  assert.equal(pageMode({ curtain: site }), 'curtain');
  assert.equal(pageMode({ curtain: true }), 'curtain');
  for (const mode of PAGE_MODES) assert.equal(pageMode({ curtain: site, mode }), mode);
  assert.equal(pageMode({ mode: 'slide' }), 'fade');
});

test('#219: an unknown transitions.page.mode fails validation', () => {
  const A = 'animations.json';
  const of = (mode) =>
    checkContent(A, {
      version: 1,
      animations: {},
      targets: {},
      transitions: { page: { leave: {}, enter: {}, mode } },
    });
  for (const mode of PAGE_MODES) assert.deepEqual(of(mode), []);
  assert.equal(of('slide').length, 1);
  assert.equal(of(false).length, 1);
});

test('#219: the curtain runs only in curtain mode, and a page can still turn it off', () => {
  assert.equal(curtainForMode({ curtain: site }, undefined), site);
  assert.equal(curtainForMode({ leave: {} }, undefined), null);
  assert.equal(curtainForMode({ curtain: site, mode: 'fade' }, undefined), null);
  assert.equal(curtainForMode({ curtain: site, mode: 'none' }, undefined), null);
  assert.deepEqual(curtainForMode({ mode: 'curtain' }, undefined), true);
  assert.equal(curtainForMode({ curtain: site, mode: 'curtain' }, { curtain: 'off' }), null);
  assert.equal(curtainForMode({ curtain: site }, { curtain: 'off' }), null);
});
