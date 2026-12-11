// The one Dialog (#64): its title and ×, open and close (the × , Esc, a click outside), the forced
// window, the focus on open, the footer, the form, the sizes. A real Dialog mounted in linkedom
// (which has no <dialog> behaviour: showModal and close are stand-ins, as in a browser).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule, window } from './helpers/dom.mjs';

after(cleanup);

const FIELDS =
  'input, textarea, select, button, a[href], [tabindex]:not([tabindex="-1"])';
const proto = Object.getPrototypeOf(document.createElement('dialog'));
Object.defineProperty(proto, 'open', {
  configurable: true,
  get() {
    return this.hasAttribute('open');
  },
});
// a browser: showModal opens it and focuses its first control; close fires `close`
proto.showModal = function () {
  this.setAttribute('open', '');
  this.querySelector(FIELDS)?.focus();
};
proto.close = function () {
  if (!this.hasAttribute('open')) return;
  this.removeAttribute('open');
  this.dispatchEvent(new window.Event('close'));
};
// Esc: the browser asks (cancel), and closes unless that was prevented
const esc = (dialog) => {
  const e = new window.Event('cancel', { cancelable: true });
  dialog.dispatchEvent(e);
  if (!e.defaultPrevented) dialog.close();
};

async function mountDialog(props = {}, { body = '<input class="in" />', actions = '', note = '' } = {}) {
  const { Component, mount, flushSync, createRawSnippet } = await load('Dialog.svelte');
  const stack = await loadModule('dialogs.svelte.js');
  const snip = (html) => createRawSnippet(() => ({ render: () => html }));
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, {
    target,
    props: {
      name: 'about',
      title: 'Hello',
      children: snip(`<div>${body}</div>`),
      ...(actions && { actions: snip(`<span>${actions}</span>`) }),
      ...(note && { note: snip(`<span>${note}</span>`) }),
      ...props,
    },
  });
  flushSync();
  const dialog = target.querySelector('dialog');
  const show = async () => {
    stack.openDialog('about');
    stack.syncDialogs();
    await new Promise((r) => setTimeout(r, 0));
    flushSync();
  };
  const clean = () => {
    stack.closeDialog('about');
    target.remove();
  };
  return { dialog, stack, show, flushSync, clean };
}

test('title: the head names the window and has a Close ×', async () => {
  const m = await mountDialog();
  assert.equal(m.dialog.getAttribute('aria-label'), 'Hello');
  assert.equal(m.dialog.querySelector('.dialog__head h3').textContent.trim(), 'Hello');
  assert.ok(m.dialog.querySelector('.dialog__head button[aria-label="Close"]'));
  m.clean();
});

test('open: it is shown when its name is on the stack, and the × takes it off', async () => {
  const m = await mountDialog();
  assert.equal(m.dialog.hasAttribute('open'), false);
  await m.show();
  assert.equal(m.dialog.hasAttribute('open'), true);
  assert.equal(m.stack.isOpen('about'), true);
  m.dialog.querySelector('button[aria-label="Close"]').click();
  m.stack.syncDialogs();
  assert.equal(m.stack.isOpen('about'), false);
  assert.equal(m.dialog.hasAttribute('open'), false);
  m.clean();
});

test('Esc and a click outside close it; a click inside does not', async () => {
  const m = await mountDialog();
  await m.show();
  m.dialog.querySelector('.in').click();
  assert.equal(m.stack.isOpen('about'), true);
  esc(m.dialog);
  assert.equal(m.stack.isOpen('about'), false);
  await m.show();
  m.dialog.click(); // the backdrop is the dialog itself
  assert.equal(m.stack.isOpen('about'), false);
  m.clean();
});

test('forced: Esc and a click outside do nothing; the × and its buttons still close it', async () => {
  const m = await mountDialog({ forced: true });
  await m.show();
  esc(m.dialog);
  m.dialog.click();
  assert.equal(m.stack.isOpen('about'), true);
  assert.equal(m.dialog.hasAttribute('open'), true);
  m.dialog.querySelector('button[aria-label="Close"]').click();
  assert.equal(m.stack.isOpen('about'), false);
  m.clean();
});

test('focus: on open it goes to the first control of the window, not the ×', async () => {
  const m = await mountDialog({}, { body: '<input class="in" />' });
  await m.show();
  assert.equal(document.activeElement, m.dialog.querySelector('.in'));
  m.clean();
});

test('focus: the window\'s own onopen decides, and it runs once the window is open', async () => {
  const seen = [];
  const m = await mountDialog({
    onopen: (el) => {
      seen.push(el.hasAttribute('open'));
      el.querySelector('.second').focus();
    },
  }, { body: '<input class="first" /><input class="second" />' });
  await m.show();
  assert.deepEqual(seen, [true]);
  assert.equal(document.activeElement, m.dialog.querySelector('.second'));
  m.clean();
});

test('footer: a note at the start and the buttons at the end; none given, none drawn', async () => {
  const bare = await mountDialog();
  assert.equal(bare.dialog.querySelector('.dialog__foot'), null);
  bare.clean();
  const m = await mountDialog({}, { note: 'N', actions: '<button class="ok">OK</button>' });
  const foot = m.dialog.querySelector('.dialog__foot');
  assert.equal(foot.children[0].textContent, 'N');
  assert.ok(foot.querySelector('.ok'));
  m.clean();
});

test('form: with onsubmit the body and the footer are one form, and Enter or Submit reaches it', async () => {
  const got = [];
  const m = await mountDialog({ onsubmit: (e) => got.push(e.type) }, { actions: '<button type="submit">Go</button>' });
  const form = m.dialog.querySelector('form');
  assert.ok(form.querySelector('.dialog__body') && form.querySelector('.dialog__foot'));
  const ev = new window.Event('submit', { bubbles: true, cancelable: true });
  form.dispatchEvent(ev);
  assert.deepEqual(got, ['submit']);
  assert.equal(ev.defaultPrevented, true);
  m.clean();
  const plain = await mountDialog();
  assert.equal(plain.dialog.querySelector('form'), null);
  plain.clean();
});

test('a head of its own replaces the title; with neither, the window draws its heads', async () => {
  const { Component, mount, flushSync, createRawSnippet } = await load('Dialog.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  mount(Component, {
    target,
    props: {
      name: 'media',
      label: 'Media',
      children: createRawSnippet(() => ({ render: () => '<p>x</p>' })),
    },
  });
  flushSync();
  const d = target.querySelector('dialog');
  assert.equal(d.querySelector('.dialog__head'), null);
  assert.equal(d.getAttribute('aria-label'), 'Media');
  target.remove();
});

test('size: s, m (the default) and l are the box’s modifier', async () => {
  const sizes = {};
  for (const size of [undefined, 's', 'l']) {
    const m = await mountDialog(size ? { size } : {});
    sizes[size ?? 'default'] = [...m.dialog.classList].find((c) => c.startsWith('dialog__box--'));
    m.clean();
  }
  assert.deepEqual(sizes, { default: 'dialog__box--m', s: 'dialog__box--s', l: 'dialog__box--l' });
});
