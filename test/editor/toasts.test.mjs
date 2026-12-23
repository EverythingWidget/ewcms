import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { load, loadModule, cleanup, document, window } from '../helpers/dom.mjs';

after(cleanup);

function stubPopover() {
  const open = new WeakSet();
  const proto = window.HTMLElement.prototype;
  const origMatches = proto.matches;
  proto.matches = function (sel) {
    if (sel === ':popover-open') return open.has(this);
    return origMatches.call(this, sel);
  };
  proto.showPopover = function () {
    open.add(this);
  };
  proto.hidePopover = function () {
    open.delete(this);
  };
  return () => {
    proto.matches = origMatches;
    delete proto.showPopover;
    delete proto.hidePopover;
  };
}

test('Toasts applies toasts__toast--ok and toasts__toast--error modifier classes', async () => {
  const [{ Component, mount, unmount, flushSync }, state] = await Promise.all([
    load('Toasts.svelte'),
    loadModule('toasts.svelte.js'),
  ]);
  const restore = stubPopover();
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target });

  try {
    state.toast('Saved page', { kind: 'ok', timeout: 0 });
    state.toast('Save failed', { kind: 'error', timeout: 0 });
    flushSync();

    const items = [...target.querySelectorAll('.toasts__toast')];
    assert.equal(items.length, 2);

    const [okToast, errorToast] = items;
    assert.ok(okToast.classList.contains('toasts__toast--ok'));
    assert.equal(okToast.classList.contains('toast--ok'), false);
    assert.ok(errorToast.classList.contains('toasts__toast--error'));
    assert.equal(errorToast.classList.contains('toast--error'), false);

    okToast.querySelector('button[aria-label="Dismiss"]').click();
    flushSync();
    assert.equal(target.querySelectorAll('.toasts__toast').length, 1);
  } finally {
    state.toasts.length = 0;
    flushSync();
    unmount(app);
    target.remove();
    restore();
  }
});
