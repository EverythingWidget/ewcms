import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../src/editor/store.js';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';

after(cleanup);

function stubWindow() {
  Object.assign(globalThis, {
    innerWidth: 1280,
    innerHeight: 844,
    matchMedia: () => ({ matches: true }),
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    CSS: { escape: (s) => s },
  });
}

function fresh() {
  const target = document.createElement('div');
  document.body.append(target);
  return target;
}

function fire(el, type, extra) {
  const ev = Object.assign(new window.Event(type, { bubbles: true, cancelable: true }), extra);
  Object.defineProperty(ev, 'currentTarget', { configurable: true, writable: true, value: null });
  el.dispatchEvent(ev);
  return ev;
}

test('DividerShapePicker, Field Switch, and ScrollBackdrop still pick and toggle', async () => {
  stubWindow();

  const picks = [];
  const divider = await load('sections/DividerShapePicker.svelte');
  const dividerTarget = fresh();
  divider.mount(divider.Component, {
    target: dividerTarget,
    props: { value: 'wave', onpick: (v) => picks.push(v) },
  });
  divider.flushSync();
  const tiles = dividerTarget.querySelector('.segmented-control--thumbs');
  assert.ok(tiles);
  fire(tiles.querySelectorAll('button')[0], 'click');
  assert.equal(picks.length, 1);

  const field = await load('fields/Field.svelte');
  const fieldTarget = fresh();
  const values = [];
  field.mount(field.Component, {
    target: fieldTarget,
    props: {
      label: 'Show the CTA button',
      type: 'boolean',
      value: false,
      onvalue: (v) => values.push(v),
    },
  });
  field.flushSync();
  const sw = fieldTarget.querySelector('.field__label > input.switch');
  assert.ok(sw);
  sw.checked = true;
  fire(sw, 'change');
  assert.deepEqual(values, [true]);

  const file = 'pages/pag-bd.json';
  const store = createStore();
  store.load({
    [file]: {
      version: 1,
      kind: 'page',
      id: 'pag-bd',
      meta: { title: 'Backdrop', description: 'x' },
      backdrop: { enabled: true, images: ['media/a.jpg'], effect: 'scroll' },
      sections: [],
    },
  });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const backdrop = await load('content/ScrollBackdrop.svelte');
  const backdropTarget = fresh();
  backdrop.mount(backdrop.Component, { target: backdropTarget, props: { live, file } });
  backdrop.flushSync();
  const head = backdropTarget.querySelector('.scroll-backdrop__head');
  assert.ok(head);
  const toggle = head.querySelector('input.switch');
  assert.equal(toggle.checked, true);
  toggle.checked = false;
  fire(toggle, 'change');
  backdrop.flushSync();
  assert.equal(store.current[file].backdrop.enabled, false);
  assert.ok(backdropTarget.querySelector('.scroll-backdrop--off'));
  const effect = backdropTarget.querySelector('.segmented-control');
  assert.ok(effect);
  fire(effect.querySelectorAll('button')[1], 'click');
  backdrop.flushSync();
  assert.equal(store.current[file].backdrop.effect, 'fade');
});
