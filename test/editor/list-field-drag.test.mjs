import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, window } from '../helpers/dom.mjs';

after(cleanup);

function pointerEvent(type, clientY, button = 0) {
  const e = new window.Event(type, { bubbles: true, cancelable: true });
  e.button = button;
  e.clientY = clientY;
  return e;
}

test('ListField drag toggles is-grabbing on documentElement without ImageList mounted', async () => {
  document.documentElement.scrollTop = 0;
  Object.defineProperty(document, 'scrollingElement', {
    configurable: true,
    value: document.documentElement,
  });
  globalThis.getComputedStyle ??= () => ({ overflowY: 'visible' });
  globalThis.requestAnimationFrame ??= () => 0;
  globalThis.cancelAnimationFrame ??= () => {};

  const { Component, mount, unmount, flushSync, createRawSnippet } = await load('ListField.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  const item = createRawSnippet(() => ({ render: () => '<span>Row</span>' }));
  const moves = [];

  const app = mount(Component, {
    target,
    props: {
      label: 'Links',
      items: ['One', 'Two'],
      onmove: (from, to) => moves.push([from, to]),
      onremove: () => {},
      onadd: () => {},
      item,
    },
  });
  flushSync();

  const list = target.querySelector('.list-field__list');
  list.getBoundingClientRect = () => ({ top: 0, bottom: 100, left: 0, right: 200, width: 200, height: 100 });
  const rows = [...list.querySelectorAll('[data-list-field-item]')];
  rows[0].getBoundingClientRect = () => ({ top: 0, bottom: 40, left: 0, right: 200, width: 200, height: 40 });
  rows[1].getBoundingClientRect = () => ({ top: 50, bottom: 90, left: 0, right: 200, width: 200, height: 40 });

  const grip = rows[0].querySelector('.list-field__grip');
  assert.equal(document.documentElement.classList.contains('is-grabbing'), false);

  grip.dispatchEvent(pointerEvent('pointerdown', 20));
  flushSync();
  assert.equal(document.documentElement.classList.contains('is-grabbing'), false);

  window.dispatchEvent(pointerEvent('pointermove', 80));
  flushSync();
  assert.equal(document.documentElement.classList.contains('is-grabbing'), true);

  window.dispatchEvent(pointerEvent('pointerup', 80));
  flushSync();
  assert.equal(document.documentElement.classList.contains('is-grabbing'), false);
  assert.deepEqual(moves, [[0, 1]]);

  grip.dispatchEvent(pointerEvent('pointerdown', 20));
  window.dispatchEvent(pointerEvent('pointermove', 80));
  flushSync();
  assert.equal(document.documentElement.classList.contains('is-grabbing'), true);

  const esc = new window.Event('keydown', { bubbles: true, cancelable: true });
  esc.key = 'Escape';
  window.dispatchEvent(esc);
  flushSync();
  assert.equal(document.documentElement.classList.contains('is-grabbing'), false);

  unmount(app);
  flushSync();
  target.remove();
});
