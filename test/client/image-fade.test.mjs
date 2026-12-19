import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { imageFade } from '../../src/client/modules/image-fade.js';

function header() {
  const { document } = parseHTML('<header><img id="done"><img id="pending"></header>');
  const root = document.querySelector('header');
  const done = root.querySelector('#done');
  Object.defineProperty(done, 'complete', { value: true });
  Object.defineProperty(done, 'naturalWidth', { value: 120 });
  return { document, root, done, pending: root.querySelector('#pending') };
}

test('header images that already loaded are marked loaded at once', () => {
  const { root, done, pending } = header();
  imageFade(root);
  assert.ok(done.classList.contains('is-loaded'));
  assert.ok(!pending.classList.contains('is-loaded'));
});

test('pending header images are marked loaded when they finish loading', () => {
  const { document, root, pending } = header();
  imageFade(root);
  pending.dispatchEvent(new document.defaultView.Event('load'));
  assert.ok(pending.classList.contains('is-loaded'));
});
