// Add page: submitting the dialog's form (the + Add button or Enter) must reach actions.pagesOp.
// Regression: Dialog caught the submit, prevented the default and called AddPageDialog's add()
// without the event, so add()'s e.preventDefault() threw and no page op was sent.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, window } from './helpers/dom.mjs';

after(cleanup);

// linkedom has no <dialog> behaviour: opened or not doesn't matter for submitting its form
const dialogProto = Object.getPrototypeOf(document.createElement('dialog'));
dialogProto.showModal ??= function () {
  this.setAttribute('open', '');
};
dialogProto.close ??= function () {
  this.removeAttribute('open');
};

test('Add page: submitting the form sends the add op', async () => {
  const { Component, mount, flushSync } = await load('AddPageDialog.svelte');
  const ops = [];
  const live = {
    files: { 'pages/pag-home.json': { version: 1, kind: 'page', id: 'pag-home', sections: [] } },
    current: () => ({}),
    store: { set() {} },
  };
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, {
    target,
    props: { live, actions: { pagesOp: async (b) => (ops.push(b), { id: 'pag-cont', slug: 'contact' }) } },
  });
  flushSync();
  const form = target.querySelector('form');
  assert.ok(form, 'the dialog has a form');
  const title = form.querySelector('input');
  title.value = 'Contact';
  title.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 0));
  flushSync();
  assert.deepEqual(ops, [{ op: 'add', slug: 'contact', title: 'Contact' }]);
});
