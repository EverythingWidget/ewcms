import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';
import { loadUi } from '../helpers/load-ui.mjs';
import { slugify } from '../../src/render/helpers.js';
import { createStore } from '../../src/editor/store.js';
import { cloneTemplate } from '../../src/widgets/list/presets.js';
import { templateFile } from '../../src/render/content/files.js';
import { readContentDir } from '../../src/cli/content.mjs';
import { SITE_B } from '../helpers/toolbar-mount.mjs';

const virtualConfig = fileURLToPath(
  new URL('../../node_modules/virtual:editor-config', import.meta.url),
);

let createLive;

before(async () => {
  if (!existsSync(virtualConfig)) mkdirSync(virtualConfig);
  if (!existsSync(join(virtualConfig, 'index.js'))) {
    writeFileSync(
      join(virtualConfig, 'package.json'),
      '{"name":"virtual:editor-config","main":"index.js"}',
    );
    writeFileSync(join(virtualConfig, 'index.js'), 'export default { fonts: [] };');
  }
  globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.assign(globalThis, { innerWidth: 1280, innerHeight: 844 });
  globalThis.CSS ??= { escape: (s) => String(s) };
  ({ createLive } = await loadModule('state/live.svelte.js'));
});

after(cleanup);

const dialogProto = Object.getPrototypeOf(document.createElement('dialog'));
dialogProto.showModal ??= function () {
  this.setAttribute('open', '');
};
dialogProto.close ??= function () {
  this.removeAttribute('open');
};

test('Add page: the slug follows slugify(title) until the slug is typed', async () => {
  const { Component, mount, unmount, flushSync } = await load('AddPageDialog.svelte');
  const live = {
    files: { 'pages/pag-home.json': { version: 1, kind: 'page', id: 'pag-home', sections: [] } },
    current: () => ({}),
    store: { set() {} },
  };
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, {
    target,
    props: { live, actions: { pagesOp: async () => null } },
  });
  flushSync();
  const title = target.querySelector('input');
  const slugInput = [...target.querySelectorAll('input')].find((i) => i.id?.endsWith('-slug'));
  title.value = 'Hello World';
  title.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();
  assert.equal(slugInput.value, slugify('Hello World'));
  slugInput.value = 'custom-slug';
  slugInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();
  title.value = 'Other Title';
  title.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();
  assert.equal(slugInput.value, 'custom-slug');
  slugInput.value = '';
  slugInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();
  assert.equal(slugInput.value, slugify('Other Title'));
  unmount(app);
  target.remove();
});

test('Field: help id is passed to the control as aria-describedby', async () => {
  const { Component, mount, unmount, flushSync } = await load('fields/Field.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, {
    target,
    props: {
      label: 'Contained width',
      type: 'text',
      value: '4',
      help: 'contained',
      onvalue() {},
    },
  });
  flushSync();
  const input = target.querySelector('input');
  assert.equal(input.getAttribute('aria-describedby'), 'help-contained');
  unmount(app);
  target.remove();
});

test('TemplateWidgetFields: text size follows ui.previewVersion and does not poll', async () => {
  const { Component, mount, unmount, flushSync } = await load('templates/TemplateWidgetFields.svelte');
  const { ui } = await loadModule('ui.svelte.js');
  const files = structuredClone(readContentDir(SITE_B));
  const tpl = cloneTemplate(
    { templates: files['templates'] || {}, sources: {}, pages: {} },
    'people',
    'preset:card',
  );
  const widgets = tpl.sections[0].widgets;
  const textIndex = widgets.findIndex((w) => w.type === 'text');
  const textId = widgets[textIndex].id;
  tpl.preview = { from: 'people', columns: 3 };
  const file = templateFile('tpl-card');
  const store = createStore();
  store.load({ ...files, [file]: tpl });
  const live = createLive(store);
  let px = '16px';
  const text = { textContent: 'Hi', parentElement: { style: { fontSize: px } } };
  const widgetEl = { dataset: { tw: textId }, classList: { contains: () => true } };
  const doc = {
    querySelectorAll: () => [widgetEl],
    createTreeWalker: () => {
      let done = false;
      return {
        nextNode: () => {
          if (done) return null;
          done = true;
          return text;
        },
      };
    },
    defaultView: {
      getComputedStyle: () => ({ fontSize: px }),
    },
  };
  const started = [];
  const orig = globalThis.setInterval;
  globalThis.setInterval = (fn, ms, ...rest) => {
    started.push(ms);
    return orig(fn, ms, ...rest);
  };
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, {
    target,
    props: { live, bridge: { doc }, file, j: textIndex },
  });
  flushSync();
  assert.equal(started.includes(700), false, 'no 700ms poll');
  assert.match(target.textContent, /Text 16 px here/);
  px = '9px';
  text.parentElement.style.fontSize = px;
  ui.previewVersion++;
  flushSync();
  assert.match(target.textContent, /Text 9 px here/);
  globalThis.setInterval = orig;
  unmount(app);
  target.remove();
});

test('selection: one widget clears multi; none closes the popup', async () => {
  const { ui, selectWidgets, deselect, showWidget } = await loadUi();
  selectWidgets(['wdg-1', 'wdg-2']);
  ui.popup = true;
  assert.deepEqual([...ui.multi], ['wdg-1', 'wdg-2']);
  selectWidgets(['wdg-1']);
  assert.deepEqual([...ui.multi], []);
  assert.equal(ui.widget, 'wdg-1');
  ui.popup = true;
  selectWidgets([]);
  assert.equal(ui.widget, null);
  assert.equal(ui.popup, false);
  selectWidgets(['wdg-3']);
  ui.popup = true;
  ui.multi = ['wdg-3', 'wdg-4'];
  showWidget('wdg-3', true);
  assert.deepEqual([...ui.multi], []);
  ui.popup = true;
  deselect();
  assert.equal(ui.widget, null);
  assert.equal(ui.popup, false);
});
