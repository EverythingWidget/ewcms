import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { applyCustomCss, CUSTOM_CSS_STYLE_ID } from '../../src/editor/preview/custom-css.js';
import { createStore } from '../../src/editor/store.js';
import { CUSTOM_CSS } from '../../src/render/content/files.js';

test('live preview applies Custom CSS updates without crashing on incomplete CSS', () => {
  const { document } = parseHTML('<!doctype html><html><head></head><body></body></html>');
  applyCustomCss(document, '.hero { color: red; }');
  const style = document.getElementById(CUSTOM_CSS_STYLE_ID);
  assert.ok(style);
  assert.equal(style.textContent, '.hero { color: red; }');
  assert.equal(document.head.lastElementChild, style);

  assert.doesNotThrow(() => applyCustomCss(document, '.hero { color:'));
  assert.equal(document.getElementById(CUSTOM_CSS_STYLE_ID).textContent, '.hero { color:');

  applyCustomCss(document, '');
  assert.equal(document.getElementById(CUSTOM_CSS_STYLE_ID).textContent, '');
  assert.equal(document.head.lastElementChild.id, CUSTOM_CSS_STYLE_ID);
});

test('editing Custom CSS in the store is a string the preview can apply', () => {
  const store = createStore();
  store.load({ [CUSTOM_CSS]: '' });
  store.set(CUSTOM_CSS, '', '.x { color:');
  assert.equal(store.current[CUSTOM_CSS], '.x { color:');
  assert.deepEqual(store.dirtyFiles(), [CUSTOM_CSS]);
  const { document } = parseHTML('<!doctype html><html><head></head><body></body></html>');
  assert.doesNotThrow(() => applyCustomCss(document, store.current[CUSTOM_CSS]));
});
