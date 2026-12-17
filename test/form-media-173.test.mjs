// Media on the one Form (#173, Part 4b): a field tells the form's save hook when its typed value
// is done (blur, Enter on one line), and the Media image's alt text and credit are an inline form
// whose fields save on their own when done, as before.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule, window } from './helpers/dom.mjs';

after(cleanup);

Object.assign(globalThis, {
  innerWidth: 1280,
  innerHeight: 844,
  addEventListener: window.addEventListener.bind(window),
  removeEventListener: window.removeEventListener.bind(window),
  ResizeObserver: class {
    observe() {}
    disconnect() {}
  },
});
globalThis.CSS ??= { escape: (v) => String(v).replace(/[^\w-]/g, (c) => '\\' + c) };
const dialogProto = Object.getPrototypeOf(document.createElement('dialog'));
Object.defineProperty(dialogProto, 'open', {
  configurable: true,
  get() {
    return this.hasAttribute('open');
  },
});
dialogProto.showModal = function () {
  this.setAttribute('open', '');
};
dialogProto.close = function () {
  if (!this.hasAttribute('open')) return;
  this.removeAttribute('open');
  this.dispatchEvent(new window.Event('close'));
};

const tick = () => new Promise((r) => setTimeout(r, 0));
const enter = () =>
  Object.defineProperty(new window.Event('keydown', { bubbles: true }), 'key', { value: 'Enter' });
const type = (el, text) => {
  el.value = text;
  el.dispatchEvent(new window.Event('input', { bubbles: true }));
};

const FILE = 'pages/pag-home.json';

test('a typed field tells the save hook which field is done on blur and on Enter, not while typing', async () => {
  const { createStore } = await import('../src/editor/store.js');
  const store = createStore();
  store.load({ [FILE]: { version: 1, kind: 'page', id: 'pag-home', title: 'Home', sub: 'Sub' } });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const { Component, mount, unmount, flushSync } = await load('fields/Form.svelte');
  const saved = [];
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, {
    target,
    props: {
      schema: {
        id: 'pag-home',
        title: 'Page settings',
        save: FILE,
        fields: [
          { pointer: '/title', label: 'Title', type: 'text' },
          { pointer: '/sub', label: 'Subtitle', type: 'multiline' },
        ],
      },
      live,
      bridge: { focusEdit() {} },
      onsave: (f) => saved.push(f.pointer),
    },
  });
  flushSync();
  try {
    const title = target.querySelector('[data-edit="' + FILE + '#/title"] input');
    type(title, 'Welcome');
    flushSync();
    assert.equal(store.current[FILE].title, 'Welcome', 'the value goes through the field loop');
    assert.deepEqual(saved, [], 'typing is not done yet');
    title.dispatchEvent(new window.Event('blur'));
    assert.deepEqual(saved, ['/title']);
    title.dispatchEvent(enter());
    assert.deepEqual(saved, ['/title', '/title'], 'Enter on one line is done too');

    const sub = target.querySelector('[data-edit="' + FILE + '#/sub"] textarea');
    sub.dispatchEvent(enter());
    assert.deepEqual(saved, ['/title', '/title'], 'Enter in a multiline field is a new line');
    sub.dispatchEvent(new window.Event('blur'));
    assert.deepEqual(saved, ['/title', '/title', '/sub']);
  } finally {
    await unmount(app);
    target.remove();
  }
});

test('the Media image is an inline form at media whose alt text and credit save on their own when done', async () => {
  const KEY = 'photos/a b.jpg';
  const posts = [];
  globalThis.fetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : {};
    if (String(url).endsWith('/__editor/media')) posts.push(body);
    const images = { [KEY]: { alt: body.alt ?? '', credit: body.credit } };
    return new Response(JSON.stringify({ images, media: { [KEY]: {} } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const { createStore } = await import('../src/editor/store.js');
  const store = createStore();
  store.load({ 'site.json': { version: 1, kind: 'site' } });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const { media, openMedia } = await loadModule('state/media.svelte.js');
  media.images = { [KEY]: { alt: '' } };
  media.manifest = { [KEY]: {} };
  const ui = (await loadModule('state/ui.svelte.js')).ui;
  const { Component, mount, unmount, flushSync } = await load('dialogs/MediaDialog.svelte');
  openMedia({ key: KEY });
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, {
    target,
    props: { live, bridge: { focusEdit() {}, path: () => '' }, actions: {} },
  });
  flushSync();
  await tick();
  flushSync();
  try {
    const form = target.querySelector('[data-at="media"]');
    assert.ok(form, 'the image is an inline form drawn at media');
    assert.ok(/No alt text yet/.test(form.textContent), 'it says the alt text is missing');
    assert.equal(ui.form, 'media/' + KEY, 'the open form path names the image');
    const at = (ptr) =>
      form.querySelector('[data-edit$="' + ptr + '"] input, [data-edit$="' + ptr + '"] textarea');

    const alt = at('/alt');
    type(alt, 'A  castle at dusk ');
    flushSync();
    assert.equal(posts.length, 0, 'nothing saves while typing');
    alt.dispatchEvent(new window.Event('blur'));
    await tick();
    assert.deepEqual(posts.at(-1), { op: 'alt', key: KEY, alt: 'A castle at dusk' });
    at('/credit/source').dispatchEvent(new window.Event('blur'));
    await tick();
    assert.equal(posts.length, 1, 'a field left unchanged does not save');

    type(at('/credit/name'), 'Eeliya');
    at('/credit/name').dispatchEvent(new window.Event('blur'));
    await tick();
    assert.deepEqual(posts.at(-1), {
      op: 'credit',
      key: KEY,
      credit: { name: 'Eeliya', source: '' },
    });
  } finally {
    await unmount(app);
    target.remove();
  }
});
