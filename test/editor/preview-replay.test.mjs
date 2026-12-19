import { test } from 'node:test';
import assert from 'node:assert/strict';

const { parseHTML } = await import('linkedom');
globalThis.window ??= globalThis; // the bridge's hook for the site (window.__siteEditor)
globalThis.CSS ??= { escape: (s) => String(s) };
const { createBridge } = await import('../../src/editor/preview/preview-runtime.js');

function preview(mode) {
  const { window: win } = parseHTML(
    '<html><head></head><body><main data-router-view><section data-sec="s1"></section></main></body></html>',
  );
  Object.assign(win, { requestAnimationFrame: () => 0, cancelAnimationFrame: () => {} });
  const calls = [];
  const bridge = createBridge({ store: { current: {} }, labelFor: () => '', clicks: () => mode });
  const api = {
    setAnimations() {},
    freeze: () => calls.push('freeze'),
    unfreeze: () => calls.push('unfreeze'),
    hooks: { beforeMount: new Set(), afterMount: new Set() },
    resolve: () => null,
    scrollRange: () => ({ start: 0, end: 100, max: 1000 }),
    scrollTop: () => 0,
  };
  globalThis.window.__siteEditor.connect(api, win);
  const to = (next) => {
    mode = next;
    bridge.clicksChanged();
    return calls.splice(0);
  };
  return { calls, to, bridge };
}

test('area switches in browse (visitor clicks before and after) never replay the page', () => {
  const p = preview('visitor');
  assert.deepEqual(p.calls.splice(0), []);
  for (let i = 0; i < 6; i++) assert.deepEqual(p.to('visitor'), [], `switch ${i + 1}`);
});

test('the animations stop into arrange clicks and play again only out of them', () => {
  const p = preview('visitor');
  assert.deepEqual(p.to('arrange'), ['freeze']);
  assert.deepEqual(p.to('arrange'), []);
  assert.deepEqual(p.to('visitor'), ['unfreeze']);
  assert.deepEqual(p.to('visitor'), []);
  assert.deepEqual(p.to('arrange'), ['freeze']);
  assert.deepEqual(p.to('visitor'), ['unfreeze']);
});

test('a page connected while arranging starts frozen; leaving arrange plays it once', () => {
  const p = preview('arrange');
  assert.deepEqual(p.calls.splice(0), ['freeze']);
  assert.deepEqual(p.to('arrange'), []);
  assert.deepEqual(p.to('visitor'), ['unfreeze']);
  assert.deepEqual(p.to('visitor'), []);
});

test('arranging: Replay and Scroll play the page once; settle stops it again', () => {
  globalThis.requestAnimationFrame ??= () => 0;
  const p = preview('arrange');
  assert.deepEqual(p.calls.splice(0), ['freeze']);
  p.bridge.replay(null);
  assert.deepEqual(p.calls.splice(0), ['unfreeze']);
  p.bridge.replay(null);
  p.bridge.scrubTo(null, 0.5);
  assert.deepEqual(p.calls.splice(0), []);
  assert.equal(p.bridge.settle(), true);
  assert.deepEqual(p.calls.splice(0), ['freeze']);
  assert.equal(p.bridge.settle(), false);
  assert.deepEqual(p.calls.splice(0), []);
  p.bridge.scrubTo(null, 0.2);
  assert.deepEqual(p.calls.splice(0), ['unfreeze']);
  assert.deepEqual(p.to('arrange'), ['freeze']);
  assert.deepEqual(p.to('visitor'), ['unfreeze']);
  p.bridge.replay(null);
  assert.equal(p.bridge.settle(), false);
  assert.deepEqual(p.calls.splice(0), []);
});

