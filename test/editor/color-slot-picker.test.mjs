import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, window } from '../helpers/dom.mjs';
import { createStore } from '../../src/editor/store.js';

const THEME = 'theme.json';
let ColorSlot;
let ColorElement;
let mount;
let unmount;
let flushSync;

before(async () => {
  globalThis.matchMedia = () => ({ matches: true });
  ({ Component: ColorSlot, mount, unmount, flushSync } = await load('fields/ColorSlot.svelte'));
  ({ Component: ColorElement } = await load('fields/ColorElement.svelte'));
});
after(cleanup);

function render(Component, props) {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target, props });
  flushSync();
  return { target, done: () => (unmount(app), target.remove()) };
}

function typeHex(hex) {
  const input = document.querySelector('input[aria-label="Hex"]');
  assert.ok(input, 'picker is open');
  input.value = hex;
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();
}

const pickerOpen = () => !!document.querySelector('input[aria-label="Hex"]');

function themeLive(theme) {
  const store = createStore();
  store.load({ [THEME]: theme });
  return { store, live: { store, get: (file, ptr) => store.get(file, ptr), changed: () => false, content: {} } };
}

test('colour slot: the swatch opens the picker, a pick writes the colour, closing keeps it', () => {
  const picks = [];
  const { target, done } = render(ColorSlot, { name: 'Accent', hex: '#ff0000', onpick: (v) => picks.push(v) });
  const thumb = target.querySelector('button[title="Pick a color"]');
  assert.equal(pickerOpen(), false);
  thumb.click();
  flushSync();
  assert.equal(thumb.getAttribute('aria-expanded'), 'true');
  typeHex('00ff00');
  assert.deepEqual(picks, ['#00ff00']);
  thumb.click();
  flushSync();
  assert.equal(pickerOpen(), false);
  assert.deepEqual(picks, ['#00ff00']);
  done();
});

test('colour slot: reset still resets', () => {
  let resets = 0;
  const { target, done } = render(ColorSlot, {
    name: 'Accent',
    hex: '#ff0000',
    onpick: () => {},
    reset: { on: true, label: 'Reset Accent', run: () => resets++ },
  });
  target.querySelector('[aria-label="Reset Accent"]').click();
  flushSync();
  assert.equal(resets, 1);
  done();
});

test('colour slot offers no reset when there is nothing to reset', () => {
  let resets = 0;
  const { target, done } = render(ColorSlot, {
    name: 'Accent',
    hex: '#ff0000',
    onpick: () => {},
    reset: { on: false, label: 'Reset Accent', run: () => resets++ },
  });
  target.querySelector('[aria-label="Reset Accent"]')?.click();
  flushSync();
  assert.equal(resets, 0);
  done();
});

test('colour element: the custom swatch opens the picker, a pick writes the role colour, closing keeps it', () => {
  const { store, live } = themeLive({ version: 1 });
  const { target, done } = render(ColorElement, { live, bridge: {} });
  const swatch = target.querySelector('button[aria-label="Custom color"], button[aria-label^="Custom color, picked"]');
  assert.ok(swatch);
  swatch.click();
  flushSync();
  assert.equal(swatch.getAttribute('aria-expanded'), 'true');
  typeHex('123456');
  const written = JSON.stringify(store.get(THEME, '/roleColors') ?? {});
  assert.match(written, /#123456/);
  document.querySelector('button[aria-label="Back"]').click();
  flushSync();
  assert.equal(pickerOpen(), false);
  assert.match(JSON.stringify(store.get(THEME, '/roleColors') ?? {}), /#123456/);
  done();
});

test('colour element: the opacity field still edits alpha', () => {
  const { store, live } = themeLive({ version: 1 });
  const { target, done } = render(ColorElement, { live, bridge: {} });
  const input = target.querySelector('input[aria-label$=": opacity (%)"]');
  assert.ok(input);
  const before = JSON.stringify(store.get(THEME, '') ?? {});
  input.value = '40';
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();
  const after = JSON.stringify(store.get(THEME, '') ?? {});
  assert.notEqual(after, before);
  assert.match(after, /40/);
  done();
});
