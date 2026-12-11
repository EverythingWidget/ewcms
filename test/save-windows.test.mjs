// F80: a failed save is a window until dismissed; unsaved edits from a reload are offered back.
// The two windows, mounted for real (linkedom has no <dialog> behaviour: stand-ins, as in a browser).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule, window } from './helpers/dom.mjs';

after(cleanup);

const proto = Object.getPrototypeOf(document.createElement('dialog'));
proto.showModal ??= function () {
  this.setAttribute('open', '');
};
proto.close ??= function () {
  this.removeAttribute('open');
};

async function mountWindow(file) {
  const { Component, mount, flushSync } = await load(file);
  const stack = await loadModule('dialogs.svelte.js');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, { target });
  flushSync();
  return { dialog: target.querySelector('dialog'), stack, flushSync, target };
}

const button = (dialog, text) =>
  [...dialog.querySelectorAll('button')].find((b) => b.textContent.trim() === text);

test('Not saved: an alert dialog with the message and the unsaved files; Close dismisses it', async () => {
  const w = await mountWindow('SaveFailedDialog.svelte');
  w.stack.openSaveFailed({ message: 'Disk full', files: [] });
  w.flushSync();
  assert.equal(w.dialog.getAttribute('role'), 'alertdialog');
  assert.match(w.dialog.textContent, /Not saved/);
  assert.match(w.dialog.textContent, /Disk full/);
  assert.equal(w.stack.isOpen('saveFailed'), true);
  button(w.dialog, 'Close').click();
  assert.equal(w.stack.isOpen('saveFailed'), false);
  w.target.remove();
});

test('Unsaved edits from before: Restore and Discard each close it and run their callback', async () => {
  for (const [text, key] of [
    ['Restore', 'onrestore'],
    ['Discard', 'ondiscard'],
  ]) {
    const w = await mountWindow('UnsavedEditsDialog.svelte');
    const ran = [];
    w.stack.openUnsavedEdits({
      t: Date.now(),
      page: 'Home',
      files: [],
      onrestore: () => ran.push('onrestore'),
      ondiscard: () => ran.push('ondiscard'),
    });
    w.flushSync();
    button(w.dialog, text).click();
    assert.deepEqual(ran, [key]);
    assert.equal(w.stack.isOpen('unsavedEdits'), false);
    w.target.remove();
  }
});

test('Unsaved edits from before: Esc does not dismiss it, so it is answered', async () => {
  const w = await mountWindow('UnsavedEditsDialog.svelte');
  w.stack.openUnsavedEdits({ t: Date.now(), page: '', files: [], onrestore() {}, ondiscard() {} });
  w.flushSync();
  const esc = new window.Event('cancel', { cancelable: true });
  w.dialog.dispatchEvent(esc);
  assert.equal(esc.defaultPrevented, true);
  assert.equal(w.stack.isOpen('unsavedEdits'), true);
  w.target.remove();
});

test('Not saved: the title shows the warning triangle', async () => {
  const w = await mountWindow('SaveFailedDialog.svelte');
  w.stack.openSaveFailed({ message: 'Disk full', files: [] });
  w.flushSync();
  const title = w.dialog.querySelector('.dialog__head h3');
  assert.match(title.textContent.trim(), /Not saved$/);
  const icon = title.querySelector('i');
  assert.ok(icon, 'the title has an icon');
  assert.ok(icon.classList.contains('fa-triangle-exclamation'), icon.className);
  assert.equal(icon.getAttribute('aria-hidden'), 'true');
  w.target.remove();
});
