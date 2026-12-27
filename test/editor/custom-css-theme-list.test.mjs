import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { menuOf } from '../../src/editor/areas.js';
import { createStore } from '../../src/editor/store.js';
import { CUSTOM_CSS } from '../../src/render/content/files.js';
import { cleanup, document, load, loadModule } from '../helpers/dom.mjs';

const virtualConfig = fileURLToPath(
  new URL('../../node_modules/virtual:editor-config', import.meta.url),
);
let madeConfig = false;
let AreaList;
let mount;
let unmount;
let flushSync;
let ui;

before(async () => {
  try {
    await mkdir(virtualConfig);
    madeConfig = true;
    await writeFile(
      join(virtualConfig, 'package.json'),
      '{"name":"virtual:editor-config","main":"index.js"}',
    );
    await writeFile(join(virtualConfig, 'index.js'), 'export default { fonts: [] };');
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  }
  globalThis.matchMedia ??= () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  globalThis.CSS ??= { escape: (s) => String(s).replace(/["\\]/g, '\\$&') };
  Object.assign(globalThis, { innerWidth: 1280, innerHeight: 844 });
  ({ Component: AreaList, mount, unmount, flushSync } = await load('AreaList.svelte'));
  ({ ui } = await loadModule('ui.svelte.js'));
});

after(async () => {
  await cleanup();
  if (madeConfig) await rm(virtualConfig, { recursive: true, force: true });
});

beforeEach(() => {
  ui.panel = 'areas';
  ui.customCss = false;
});

test('Theme list shows Custom CSS after Layout and opens the Custom CSS popup with the hint', async () => {
  assert.deepEqual(
    menuOf('theme').map((a) => a.label),
    ['Color', 'Typography', 'Layout', 'Custom CSS', 'Animations'],
  );

  const store = createStore();
  store.load({ [CUSTOM_CSS]: '' });
  const { createLive } = await loadModule('state/live.svelte.js');
  const live = createLive(store);
  const target = document.createElement('div');
  document.body.append(target);
  const opened = [];
  const app = mount(AreaList, {
    target,
    props: { live, actions: { setPanel: (p) => opened.push(p) } },
  });
  flushSync();

  const labels = [...target.querySelectorAll('[data-area]')].map((r) => r.getAttribute('data-area'));
  assert.ok(labels.indexOf('custom-css') === labels.indexOf('layout') + 1);

  target.querySelector('[data-area="custom-css"]').click();
  flushSync();
  await new Promise((r) => setTimeout(r, 0));
  flushSync();

  assert.deepEqual(opened, []);
  assert.equal(ui.panel, 'areas');
  assert.ok(target.querySelector('[data-area="layout"]'));
  const popup = document.querySelector('[role="dialog"][aria-label="Custom CSS settings"]');
  assert.ok(popup, 'Custom CSS popup opens');
  assert.equal(popup.querySelector('.settings-popup__name')?.textContent.trim(), 'Custom CSS');
  assert.match(popup.textContent, /theme\/custom\.css · loaded last, updates preview live/);
  assert.equal(popup.querySelector('[aria-label="Custom CSS"]')?.tagName, 'TEXTAREA');

  unmount(app);
  target.remove();
});
