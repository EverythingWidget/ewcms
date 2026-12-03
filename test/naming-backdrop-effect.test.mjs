// #19 naming: the scroll backdrop's "transition" is its "effect" (scroll | fade; a page's
// "transition" and animations.json "transitions" are the page change, untouched), and the
// dialogs' helper is closeOnOutsideClick (it was closeOnBackdrop, not the page backdrop).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  checkBackdrop,
  renderBackdrop,
  BACKDROP_DEFAULTS,
  EFFECTS,
} from '../src/render/backdrop.js';
import { closeOnOutsideClick } from '../src/editor/lib/modal.js';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const P = ['a.jpg', 'b.jpg'];

test('a backdrop stores "effect"; the old "transition" key is not a backdrop setting', () => {
  assert.deepEqual(EFFECTS, ['scroll', 'fade']);
  assert.equal(BACKDROP_DEFAULTS.effect, 'scroll');
  assert.equal('transition' in BACKDROP_DEFAULTS, false);
  assert.deepEqual(checkBackdrop({ photos: P, effect: 'fade', scrub: true }), []);
  assert.deepEqual(checkBackdrop({ photos: P, transition: 'fade' }), [
    'backdrop: "transition" is not a backdrop setting',
  ]);
  assert.match(
    checkBackdrop({ photos: P, effect: 'slide' }).join(),
    /"effect" must be scroll or fade/,
  );
  // the page script gets the effect
  const out = renderBackdrop({ media: {}, photos: {} }, { photos: P, effect: 'fade' });
  const opts = JSON.parse(out.match(/data-backdrop="([^"]+)"/)[1].replaceAll('&quot;', '"'));
  assert.equal(opts.effect, 'fade');
  assert.doesNotMatch(read('src/client/modules/backdrop.js'), /opts\.transition/);
  assert.match(
    read('src/editor/svelte/ScrollBackdrop.svelte'),
    /choice\('effect', 'Effect', options\(EFFECTS\), effect\)/,
  );
});

test('closeOnOutsideClick: a click on the dialog itself (its backdrop) closes it, inside does not', () => {
  const on = {};
  let closed = 0;
  const dialog = {
    addEventListener: (k, f) => (on[k] = f),
    removeEventListener: (k) => delete on[k],
    close: () => closed++,
  };
  const off = closeOnOutsideClick(dialog);
  on.click({ target: {} });
  assert.equal(closed, 0);
  on.click({ target: dialog });
  assert.equal(closed, 1);
  off();
  assert.equal(on.click, undefined);
  for (const f of [
    'AddPageModal',
    'ItemModal',
    'PreviewModal',
    'PublishModal',
    'SourcesModal',
    'WidgetsModal',
  ])
    assert.match(read(`src/editor/svelte/${f}.svelte`), /\{@attach closeOnOutsideClick\}/, f);
});
