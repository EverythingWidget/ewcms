import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';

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

let mount;
let unmount;
let flushSync;
let LinkField;
let MediaDialog;
let ui;
let media;
let openMedia;

before(async () => {
  ({ Component: LinkField, mount, unmount, flushSync } = await load('fields/LinkField.svelte'));
  ({ ui } = await loadModule('state/ui.svelte.js'));
  ({ media, openMedia } = await loadModule('state/media.svelte.js'));
  ({ Component: MediaDialog } = await load('dialogs/MediaDialog.svelte'));
});

const click = (el) => {
  el.dispatchEvent(new window.Event('click', { bubbles: true, cancelable: true }));
};

test('File is the fifth LinkField tab and shows the image-style picker row', () => {
  ui.pages = [{ kind: 'page', pid: 'pag-home', title: 'Home', path: '/' }];
  media.downloads = {
    'brochure.pdf': { name: 'brochure.pdf', size: 240 * 1024, type: 'PDF', source: 'local' },
  };
  const target = document.createElement('div');
  document.body.append(target);
  const calls = [];
  const live = { sources: [], get: () => [], schema: () => null };
  const app = mount(LinkField, {
    target,
    props: {
      live,
      edit: 'pages/pag-home.json#/sections/0/widgets/0/config/link',
      value: { file: 'brochure.pdf' },
      onvalue: (v) => calls.push(v),
    },
  });
  flushSync();
  const tabs = [...target.querySelectorAll('[role="radio"]')].map((b) => b.textContent.trim());
  assert.deepEqual(tabs, ['Page', 'Phone', 'Email', 'URL', 'File']);
  assert.equal(
    [...target.querySelectorAll('[role="radio"]')]
      .find((b) => b.getAttribute('aria-checked') === 'true')
      .textContent.trim(),
    'File',
  );
  const row = target.querySelector('.file-field');
  assert.ok(row, 'File mode uses the 64px picker row');
  assert.match(row.textContent, /File/);
  assert.match(row.textContent, /brochure\.pdf/);
  assert.match(row.textContent, /PDF · 240 KB · local/);
  assert.ok(row.querySelector('[aria-label="Change Link in Media"], [aria-label="Change File in Media"]'));
  click(row.querySelector('.file-field__thumb'));
  flushSync();
  assert.equal(ui.media.tab, 'files');
  click(row.querySelector('[aria-label="Remove File"]'));
  flushSync();
  assert.deepEqual(calls.at(-1), undefined);
  unmount(app);
  target.remove();
});

test('an empty File tab shows + and No file, and the library button opens Media Files', () => {
  ui.pages = [];
  media.downloads = {};
  const target = document.createElement('div');
  document.body.append(target);
  const live = { sources: [], get: () => [], schema: () => null };
  const app = mount(LinkField, {
    target,
    props: { live, value: undefined, empty: 'No link', onvalue() {} },
  });
  flushSync();
  const fileTab = [...target.querySelectorAll('[role="radio"]')].find((b) => b.textContent.trim() === 'File');
  click(fileTab);
  flushSync();
  const row = target.querySelector('.file-field');
  assert.ok(row.classList.contains('is-empty'));
  assert.match(row.textContent, /No file/);
  assert.ok(row.querySelector('.fa-plus'));
  click(row.querySelector('[aria-label="Choose File in Media"]'));
  flushSync();
  assert.equal(ui.media.tab, 'files');
  unmount(app);
  target.remove();
});

test('Media switches Images | Files, lists a file, and Use this file stores { file }', async () => {
  const storeSets = [];
  const live = {
    loaded: true,
    files: {},
    get: () => undefined,
    store: { set: (...args) => storeSets.push(args) },
  };
  media.downloads = {
    'brochure.pdf': { name: 'brochure.pdf', size: 240 * 1024, type: 'PDF', source: 'local' },
  };
  media.images = {};
  media.manifest = {};
  globalThis.fetch = async (url) => {
    if (String(url).includes('/__editor/files'))
      return new Response(JSON.stringify({ ok: true, r2: false, files: media.downloads }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    return new Response('{}', { status: 404 });
  };
  openMedia({
    key: '',
    pick: 'pages/pag-home.json#/sections/0/widgets/0/config/link',
    tab: 'files',
  });
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(MediaDialog, {
    target,
    props: { live, bridge: { focusEdit() {}, path: () => '' }, actions: {} },
  });
  flushSync();
  await tick();
  flushSync();
  const tabs = [...target.querySelectorAll('[role="tab"]')].map((b) => b.textContent.trim());
  assert.ok(tabs.includes('Images') && tabs.includes('Files'), tabs.join(','));
  const fileBtn = [...target.querySelectorAll('.media-dialog__file')].find((b) =>
    b.textContent.includes('brochure.pdf'),
  );
  assert.ok(fileBtn, 'the Files tab lists brochure.pdf');
  click(fileBtn);
  flushSync();
  assert.deepEqual(storeSets.at(-1)?.[2], { file: 'brochure.pdf' });
  unmount(app);
  target.remove();
});
