import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';

after(cleanup);

// linkedom has no <dialog> behaviour: opened or not doesn't matter for submitting its form
const dialogProto = Object.getPrototypeOf(document.createElement('dialog'));
dialogProto.showModal ??= function () {
  this.setAttribute('open', '');
};
dialogProto.close ??= function () {
  this.removeAttribute('open');
};
if (!('open' in dialogProto))
  Object.defineProperty(dialogProto, 'open', {
    get() {
      return this.hasAttribute('open');
    },
  });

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

test('Add page: a slug that starts with a language code, or another page’s own slug, shows the error and sends nothing', async () => {
  const { Component, mount, unmount, flushSync } = await load('AddPageDialog.svelte');
  const ops = [];
  const live = {
    files: {
      'site.json': { version: 1, url: 'https://x.nl', lang: 'nl', languages: ['nl', 'en'] },
      'routes.json': { version: 1, routes: { '/': 'pag-home', '/team-x/': 'pag-team' } },
      'lang/routes.json': { version: 1, slugs: { 'pag-team': 'team', 'pag-home': 'begin' } },
      'pages/pag-home.json': { version: 1, kind: 'page', id: 'pag-home', sections: [] },
      'pages/pag-team.json': { version: 1, kind: 'page', id: 'pag-team', sections: [] },
    },
    current: () => ({}),
    store: { set() {} },
  };
  for (const [title, error] of [
    ['En', /"en" is a language code/],
    ['Team', /\/team\/ is taken/],
    ['Begin', /\/begin\/ is taken/],
  ]) {
    const target = document.createElement('div');
    document.body.append(target);
    const app = mount(Component, {
      target,
      props: { live, actions: { pagesOp: async (b) => (ops.push(b), null) } },
    });
    flushSync();
    const form = target.querySelector('form');
    const input = form.querySelector('input');
    input.value = title;
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    flushSync();
    assert.match(target.textContent, error, title);
    form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 0));
    flushSync();
    unmount(app);
    target.remove();
  }
  assert.deepEqual(ops, []);
});


test('Add page: "In the menu" opens off every time, with a note saying where the page goes', async () => {
  const { Component, mount, unmount, flushSync } = await load('AddPageDialog.svelte');
  const dialogs = await loadModule('dialogs.svelte.js');
  const live = {
    files: { 'pages/pag-home.json': { version: 1, kind: 'page', id: 'pag-home', sections: [] } },
    current: () => ({}),
    store: { set() {}, batch: (f) => f() },
  };
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, {
    target,
    props: { live, actions: { pagesOp: async () => ({ id: 'pag-cont', slug: 'contact' }), save() {} } },
  });
  flushSync();
  const settle = async () => {
    await new Promise((r) => setTimeout(r, 0));
    flushSync();
  };
  const open = async () => {
    dialogs.openDialog('addPage');
    dialogs.syncDialogs();
    await settle();
  };
  const menuSwitch = () => target.querySelector('input[type="checkbox"]');

  await open();
  assert.equal(menuSwitch().checked, false);
  assert.match(target.textContent, /Not in the menu yet/);

  menuSwitch().checked = true;
  menuSwitch().dispatchEvent(new window.Event('change', { bubbles: true }));
  flushSync();
  assert.match(target.textContent, /Added to the header menu/);
  assert.doesNotMatch(target.textContent, /Not in the menu yet/);

  const title = target.querySelector('input');
  title.value = 'Contact';
  title.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();
  target.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await settle();
  dialogs.closeDialog('addPage');
  dialogs.syncDialogs();
  await settle();

  await open();
  assert.equal(menuSwitch().checked, false);
  assert.match(target.textContent, /Not in the menu yet/);
  unmount(app);
  target.remove();
});


test('#52: Add page with "In the menu" on and a parent selected appends to that parent’s children', async () => {
  Object.assign(globalThis, {
    innerWidth: 1024,
    innerHeight: 768,
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  const { Component, mount, unmount, flushSync } = await load('AddPageDialog.svelte');
  const dialogs = await loadModule('dialogs.svelte.js');
  const sets = [];
  const headerData = {
    version: 1,
    header: [
      { id: 'mn-home', page: 'pag-home' },
      { id: 'mn-beh1', children: [{ id: 'mn-acne', page: 'pag-acne' }] },
      { id: 'mn-work', items: 'work' },
    ],
  };
  const langHeaderData = {
    version: 1,
    labels: { 'mn-home': 'Home', 'mn-beh1': 'Behandelingen', 'mn-work': 'Work' },
  };
  const live = {
    files: { 'pages/pag-home.json': { version: 1, kind: 'page', id: 'pag-home', sections: [] } },
    current: (file) =>
      file === 'header.json' ? headerData : file === 'lang/header.json' ? langHeaderData : {},
    store: {
      set: (file, ptr, value) => sets.push({ file, ptr, value }),
      batch: (f) => f(),
    },
  };
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, {
    target,
    props: { live, actions: { pagesOp: async () => ({ id: 'pag-mass', slug: 'massage' }) } },
  });
  flushSync();
  const settle = async () => {
    await new Promise((r) => setTimeout(r, 0));
    flushSync();
  };

  dialogs.openDialog('addPage');
  dialogs.syncDialogs();
  await settle();

  const menuSwitch = target.querySelector('input[type="checkbox"]');
  menuSwitch.checked = true;
  menuSwitch.dispatchEvent(new window.Event('change', { bubbles: true }));
  flushSync();

  const selectBtn = target.querySelector('button.select');
  assert.ok(selectBtn);
  assert.match(selectBtn.textContent, /Top level/);
  selectBtn.dispatchEvent(new window.Event('click', { bubbles: true }));
  flushSync();

  const opts = [...target.querySelectorAll('[role="option"]')];
  const optLabels = opts.map((o) => o.textContent.trim());
  assert.ok(optLabels.includes('Top level'));
  assert.ok(optLabels.includes('Behandelingen'));
  assert.ok(!optLabels.includes('Work'));

  const behOpt = opts.find((o) => o.textContent.trim() === 'Behandelingen');
  behOpt.dispatchEvent(new window.Event('click', { bubbles: true }));
  flushSync();

  const title = target.querySelector('input');
  title.value = 'Massage';
  title.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();

  target.querySelector('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await settle();

  const headerSet = sets.find((s) => s.file === 'header.json' && s.ptr === '/header');
  assert.ok(headerSet);
  const parent = headerSet.value.find((it) => it.id === 'mn-beh1');
  assert.equal(parent.children.length, 2);
  assert.equal(parent.children[1].page, 'pag-mass');
  const addedId = parent.children[1].id;
  const labelSet = sets.find((s) => s.file === 'lang/header.json' && s.ptr === `/labels/${addedId}`);
  assert.ok(labelSet);
  assert.equal(labelSet.value, 'Massage');

  unmount(app);
  target.remove();
});
