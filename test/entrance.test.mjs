// Page entrance: the curtain or none per page (curtain.js, entrance-curtain.js) and its editor parts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { curtainFor, curtainMode } from '../src/client/anim/curtain.js';
import { checkContent } from '../src/render/validate.js';
import { createStore } from '../src/editor/store.js';
import { setCurtainMode } from '../src/editor/svelte/animations/entrance-curtain.js';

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
  assert.equal(of({ curtain: 'global', overrides: { total: 2 } }).length, 1); // no per-page timing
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

