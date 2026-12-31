import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cleanup, document, load, loadModule } from '../helpers/dom.mjs';
import { createStore } from '../../src/editor/store.js';
import { widgetFormSchema } from '../../src/editor/forms/schema.js';
import { templatesOp } from '../../src/editor/server/editor-server.mjs';
import { readContentFiles, save } from '../../src/editor/server/local-data-layer.mjs';
import { roleColorsCss, templateClass } from '../../src/render/theme/colors.js';
import { THEME } from '../../src/render/content/files.js';
import { SITE_A } from '../fixtures/index.mjs';
import { tempDir } from '../helpers/temp-dir.mjs';

const F = 'pages/pag-boha.json';
const LIST = 'wdg-xh7b';
const SOURCE = { background: 3, text: 1, accent: 4 };

let Form;
let mount;
let unmount;
let flushSync;
let createLive;

before(async () => {
  globalThis.matchMedia = () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
  });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.assign(globalThis, { innerWidth: 1280, innerHeight: 844 });
  globalThis.CSS ??= { escape: (s) => String(s) };
  ({ Component: Form, mount, unmount, flushSync } = await load('fields/Form.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
});

after(() => {
  cleanup();
});

function site() {
  const root = tempDir('ewcms-dup-roles-');
  fs.cpSync(SITE_A, root, {
    recursive: true,
    filter: (p) => !/[\\/](dist|\.generated)([\\/]|$)/.test(p),
  });
  fs.writeFileSync(
    path.join(root, 'content', 'theme.json'),
    JSON.stringify({
      version: 1,
      layout: { containedCols: 96 },
      roleColors: { dark: { templates: { 'preset:card': SOURCE } } },
    }),
  );
  return root;
}

function listAt(page) {
  for (const [si, section] of page.sections.entries()) {
    const wi = section.widgets.findIndex((w) => w.id === LIST);
    if (wi >= 0) return { si, wi, widget: section.widgets[wi] };
  }
  throw new Error(`no ${LIST}`);
}

function reply(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('duplicate, then reload the store from disk: the List template keeps the source role colours', async () => {
  const root = site();
  const files = readContentFiles(root);
  const store = createStore();
  store.load(files);
  const live = createLive(store);
  const { si, wi, widget } = listAt(files[F]);
  const schema = widgetFormSchema(widget, ['sections', si, 'widgets', wi], F);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Form, {
    target,
    props: { schema, live, tab: 'content', sourceIds: ['people'], transient: true },
  });
  flushSync();
  const fetchWas = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const pathName = String(url);
    const body = opts.body ? JSON.parse(opts.body) : {};
    if (pathName.includes('/__editor/templates')) {
      const { status, body: out } = templatesOp(root, body);
      return reply(status, out);
    }
    if (pathName.includes('/__editor/save')) {
      const { status, body: out } = save(root, body.files);
      return reply(status, out);
    }
    return fetchWas(url, opts);
  };
  try {
    target.querySelector('[data-duplicate]').click();
    for (
      let i = 0;
      i < 50 && live.get(F, `/sections/${si}/widgets/${wi}/config/template`) === 'preset:card';
      i++
    )
      await new Promise((r) => setTimeout(r, 10));
    flushSync();
    const used = live.get(F, `/sections/${si}/widgets/${wi}/config/template`);
    assert.match(used, /^tpl-[a-z0-9]{4}$/);
    const reloaded = createStore();
    reloaded.load(readContentFiles(root));
    assert.equal(reloaded.current[F].sections[si].widgets[wi].config.template, used);
    assert.deepEqual(reloaded.current[THEME].roleColors.dark.templates[used], SOURCE);
    assert.deepEqual(reloaded.current[THEME].roleColors.dark.templates['preset:card'], SOURCE);
    const css = roleColorsCss(reloaded.current[THEME]);
    const rule =
      css.split('\n').find((l) => l.startsWith(`.rc-dark .${templateClass(used)} {`)) || '';
    assert.match(rule, /--color-background: var\(--palette-3\)/);
    assert.match(rule, /--color-text: var\(--palette-1\)/);
    assert.match(rule, /--color-accent: var\(--palette-4\)/);
  } finally {
    globalThis.fetch = fetchWas;
    unmount(app);
    target.remove();
  }
});

test('duplicate keeps an unsaved theme edit and marks copied role colours as saved', async () => {
  const root = site();
  const files = readContentFiles(root);
  const store = createStore();
  store.load(files);
  store.set(THEME, '/layout/containedCols', 80);
  const live = createLive(store);
  const { si, wi, widget } = listAt(files[F]);
  const schema = widgetFormSchema(widget, ['sections', si, 'widgets', wi], F);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Form, {
    target,
    props: { schema, live, tab: 'content', sourceIds: ['people'], transient: true },
  });
  flushSync();
  const fetchWas = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const pathName = String(url);
    const body = opts.body ? JSON.parse(opts.body) : {};
    if (pathName.includes('/__editor/templates')) {
      const { status, body: out } = templatesOp(root, body);
      return reply(status, out);
    }
    if (pathName.includes('/__editor/save')) {
      const { status, body: out } = save(root, body.files);
      return reply(status, out);
    }
    return fetchWas(url, opts);
  };
  try {
    target.querySelector('[data-duplicate]').click();
    for (
      let i = 0;
      i < 50 && live.get(F, `/sections/${si}/widgets/${wi}/config/template`) === 'preset:card';
      i++
    )
      await new Promise((r) => setTimeout(r, 10));
    flushSync();
    const used = live.get(F, `/sections/${si}/widgets/${wi}/config/template`);
    assert.match(used, /^tpl-[a-z0-9]{4}$/);
    assert.equal(store.get(THEME, '/layout/containedCols'), 80);
    assert.equal(store.changedAt(THEME, '/layout/containedCols'), true);
    assert.ok(store.dirtyFiles().includes(THEME));
    assert.equal(store.canUndo(), true);
    const copied = `/roleColors/dark/templates/${used}`;
    assert.deepEqual(store.get(THEME, copied), SOURCE);
    assert.deepEqual(store.getBase(THEME, copied), SOURCE);
    assert.equal(store.changedAt(THEME, copied), false);
    while (store.canUndo() && store.get(THEME, '/layout/containedCols') === 80) store.undo();
    assert.equal(store.get(THEME, '/layout/containedCols'), 96);
    assert.deepEqual(store.get(THEME, copied), SOURCE);
    assert.equal(store.changedAt(THEME, copied), false);
  } finally {
    globalThis.fetch = fetchWas;
    unmount(app);
    target.remove();
  }
});
