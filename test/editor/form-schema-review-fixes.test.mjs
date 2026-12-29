import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';
import { widgetAt } from '../../src/editor/lib/widget-at.js';
import { setItemEdit } from '../../src/editor/lib/item-section.js';
import { writeFormField } from '../../src/editor/forms/write/index.js';
import { layerWidget } from '../../src/editor/overlay/layout-ops.js';
import { redirectsFormSchema } from '../../src/editor/forms/site.js';
import { widgetSourceFormSchema, widgetSourceLiveSchema } from '../../src/editor/forms/source.js';
import {
  widgetTemplateSource,
  templateWithFile,
} from '../../src/editor/svelte/templates/template-pick.js';
import { createStore } from '../../src/editor/store.js';
import { ROUTES } from '../../src/render/content/files.js';
import { widgetFormSchema } from '../../src/editor/forms/schema.js';
import { ui } from '../../src/editor/svelte/state/ui.svelte.js';

let Form;
let mount;
let unmount;
let flushSync;
let createLive;
let uiState;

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
  ({ ui: uiState } = await loadModule('state/ui.svelte.js'));
});

after(() => {
  ui.editFrom = '';
  ui.otherPaths = [];
  if (uiState) uiState.focusParam = null;
  setItemEdit({ path: '/' });
  cleanup();
});

function liveOf(files) {
  const store = createStore();
  store.load(files);
  return createLive(store);
}

const ITEM_WIDGET = {
  id: 'wdg-one1',
  type: 'text',
  title: 'A',
  layout: { base: { col: 1, span: 40, row: 1, rows: 2 } },
};

function itemFiles() {
  return {
    'site.json': { version: 1, lang: 'en' },
    'routes.json': {
      version: 1,
      routes: { '/': 'pag-home', '/people/[person]/': { page: 'pag-peop', source: 'people' } },
    },
    'pages/pag-home.json': { version: 1, kind: 'page', id: 'pag-home', sections: [] },
    'pages/pag-peop.json': {
      version: 1,
      kind: 'page',
      id: 'pag-peop',
      main: 'wdg-main',
      sections: [
        {
          id: 'sec-main',
          widgets: [
            {
              id: 'wdg-main',
              type: 'text',
              title: 'Main',
              source: {
                mode: 'url',
                where: { op: 'and', rules: [{ param: 'person', property: 'id' }] },
              },
            },
          ],
        },
        { id: 'sec-from', from: { property: 'article' } },
      ],
    },
    'sources/people.json': {
      version: 1,
      items: [
        {
          id: 'itm-ada1',
          name: 'Ada',
          article: {
            id: 'sec-art',
            widgets: [ITEM_WIDGET, { id: 'wdg-two2', type: 'text', title: 'B' }],
          },
        },
      ],
    },
    'sources/people.schema.json': {
      version: 1,
      title: 'name',
      properties: [
        { key: 'name', type: 'text', label: 'Name' },
        { key: 'article', type: 'section', label: 'Article' },
      ],
    },
    'animations.json': { version: 1, animations: {}, targets: {} },
  };
}

test('item-section widgets are located from their source pointer', () => {
  const live = liveOf(itemFiles());
  const route = live.routes.find((r) => r.album?.id === 'itm-ada1');
  assert.ok(route?.path, JSON.stringify(live.routes.map((r) => r.path)));
  setItemEdit({ path: route.path });
  ui.editFrom = 'article';
  const f = {
    file: 'sources/people.json',
    ptr: '/items/0/article/widgets/wdg-one1/size',
  };
  const loc = widgetAt(live, f);
  assert.deepEqual(loc, { file: 'pages/pag-peop.json', at: 1, j: 0, id: 'wdg-one1' });
  writeFormField(live, { ...f, type: 'aspect', pointer: '/size', write: 'aspect' }, 'aspect');
  assert.equal(live.get('sources/people.json', '/items/0/article/widgets/wdg-one1/aspect'), '4:5');
  layerWidget(live.store, loc.file, loc.at, loc.j, 1);
  assert.equal(live.get('sources/people.json', '/items/0/article/widgets/wdg-one1/layer'), 1);
});

test('redirects include other-language paths and skip a missing-page warning', () => {
  ui.otherPaths = ['/en/about/'];
  const live = liveOf({
    'site.json': { version: 1, lang: 'nl', languages: ['nl', 'en'] },
    [ROUTES]: {
      version: 1,
      routes: { '/': 'pag-home', '/over-ons/': 'pag-abou' },
      redirects: [{ from: '/old/', to: '/en/about/' }],
    },
    'pages/pag-home.json': { version: 1, kind: 'page', id: 'pag-home' },
    'pages/pag-abou.json': { version: 1, kind: 'page', id: 'pag-abou' },
  });
  const schema = redirectsFormSchema(live, { otherPaths: ui.otherPaths });
  const item = schema.fields.find((f) => f.ptr === '/redirects').items[0];
  const to = item.find((f) => f.pointer === '/redirects/0/to');
  assert.ok(
    to.options.some((o) => o[0] === '/en/about/' && o[1] === '/en/about/'),
    JSON.stringify(to.options),
  );
  assert.equal(
    schema.fields.some((f) => f.tone === 'warn'),
    false,
  );
  ui.otherPaths = [];
  const missing = redirectsFormSchema(live, { otherPaths: ui.otherPaths });
  const missingTo = missing.fields
    .find((f) => f.ptr === '/redirects')
    .items[0].find((f) => f.pointer === '/redirects/0/to');
  assert.ok(missingTo.options.some((o) => String(o[1]).includes('(no page)')));
});

test('From URL lists keep the template sample source', () => {
  const live = liveOf({
    'site.json': { version: 1, lang: 'en' },
    'routes.json': {
      version: 1,
      routes: { '/people/[person]/': { page: 'pag-peop', source: 'people' } },
    },
    'pages/pag-peop.json': {
      version: 1,
      kind: 'page',
      id: 'pag-peop',
      main: 'wid-main',
      sections: [
        {
          id: 'sec-list',
          widgets: [
            {
              id: 'wid-main',
              type: 'text',
              title: 'Main',
              source: {
                mode: 'url',
                where: { op: 'and', rules: [{ param: 'person', property: 'id' }] },
              },
            },
            {
              id: 'wid-list',
              type: 'list',
              source: { mode: 'url' },
              config: { template: 'preset:card' },
            },
          ],
        },
      ],
    },
    'sources/people.json': {
      version: 1,
      items: [{ id: 'itm-ada1', name: 'Ada' }],
    },
    'sources/people.schema.json': {
      version: 1,
      title: 'name',
      properties: [{ key: 'name', type: 'text', label: 'Name' }],
    },
  });
  setItemEdit({ path: '/people/[person]/' });
  const source = widgetTemplateSource(live, {
    file: 'pages/pag-peop.json',
    ptr: '/sections/0/widgets/1/config/template',
  });
  assert.equal(source, 'people');
  assert.equal(templateWithFile('templates/tpl-card.json'), 'template');
  assert.equal(templateWithFile('pages/pag-peop.json'), 'page');
});

test('duplicate note clears when the template changes', async () => {
  const F = 'pages/pag-list.json';
  const live = liveOf({
    'site.json': { version: 1, lang: 'en' },
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-list',
      sections: [
        {
          id: 'sec-list',
          widgets: [
            {
              id: 'wid-list',
              type: 'list',
              source: { mode: 'all', from: 'people' },
              config: { template: 'preset:card' },
            },
          ],
        },
      ],
    },
    'sources/people.json': { version: 1, items: [{ id: 'itm-a', name: 'Ada' }] },
    'sources/people.schema.json': {
      version: 1,
      properties: [{ key: 'name', type: 'text', label: 'Name' }],
    },
    'theme.json': { version: 1 },
    'animations.json': { version: 1, animations: {}, targets: {} },
  });
  live.store.set(F, '/sections/0/widgets/0/title', 'Keep dirty', { source: 'panel' });
  const widget = live.get(F, '/sections/0/widgets/0');
  const schema = widgetFormSchema(widget, ['sections', 0, 'widgets', 0], F);
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Form, {
    target,
    props: { schema, live, tab: 'content', sourceIds: ['people'], transient: true },
  });
  flushSync();
  const fetchWas = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify({ id: 'tpl-copy', file: 'templates/tpl-copy.json', data: { name: 'Copy' } }),
      {
        status: 200,
        headers: { 'content-type': 'application/json' },
      },
    );
  try {
    target.querySelector('[data-duplicate]').click();
    await new Promise((r) => setTimeout(r, 20));
    flushSync();
    assert.match(
      target.querySelector('[data-template-note]').textContent,
      /Saved as template tpl-copy/,
    );
    live.store.set(F, '/sections/0/widgets/0/config/template', 'preset:plain', {
      source: 'panel',
      structure: true,
    });
    flushSync();
    assert.equal(target.querySelector('[data-template-note]').textContent.trim(), '');
  } finally {
    globalThis.fetch = fetchWas;
  }
  unmount(app);
  target.remove();
});

test('embedded list-lead and widget-source keep their layout wrappers', async () => {
  const F = 'pages/pag-home.json';
  const live = liveOf({
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-home',
      sections: [
        {
          id: 'sec-a',
          widgets: [
            { id: 'wid-list', type: 'list', source: { mode: 'all', from: 'people' } },
            { id: 'wid-btn', type: 'button', label: 'Hello' },
          ],
        },
      ],
    },
    'sources/people.json': { version: 1, items: [{ id: 'itm-a', name: 'Ada' }] },
    'sources/people.schema.json': {
      version: 1,
      properties: [{ key: 'name', type: 'text', label: 'Name' }],
    },
    'animations.json': { version: 1, animations: {}, targets: {} },
  });
  const list = live.get(F, '/sections/0/widgets/0');
  const text = live.get(F, '/sections/0/widgets/1');
  for (const [widget, at, cls] of [
    [list, 0, 'embedded-form--lead'],
    [text, 1, 'embedded-form--source'],
  ]) {
    const schema = widgetFormSchema(widget, ['sections', 0, 'widgets', at], F);
    const target = document.createElement('div');
    document.body.append(target);
    const app = mount(Form, {
      target,
      props: { schema, live, tab: 'content', sourceIds: ['people'], transient: true },
    });
    flushSync();
    assert.ok(target.querySelector('.' + cls), cls);
    unmount(app);
    target.remove();
  }
});

test('Main widget unsaved indicator points at /main', () => {
  const schema = widgetSourceFormSchema({
    file: 'pages/pag-team.json',
    base: '/sections/0/widgets/0',
    mode: 'url',
    options: [['url', 'From URL']],
    main: true,
    showMain: true,
    hint: { text: 'A page per item', warn: false },
  });
  const main = schema.fields.find((f) => f.pointer === '/main');
  assert.equal(main.ptr, '/main');
  assert.equal(main.widgetPtr, '/sections/0/widgets/0');
  const live = liveOf({
    'pages/pag-team.json': { version: 1, kind: 'page', id: 'pag-team', main: 'wid-team' },
  });
  live.store.set('pages/pag-team.json', '/main', undefined, { source: 'panel', structure: true });
  assert.equal(live.changed('pages/pag-team.json', main.ptr), true);
  assert.equal(live.changed('pages/pag-team.json', '/sections/0/widgets/0'), false);
});

test('turning Main on for widget B keeps the previous main widget', () => {
  const F = 'pages/pag-peop.json';
  const live = liveOf({
    'site.json': { version: 1, lang: 'en' },
    'routes.json': {
      version: 1,
      routes: { '/people/[person]/': { page: 'pag-peop', source: 'people' } },
    },
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-peop',
      main: 'wdg-a',
      sections: [
        {
          id: 'sec-main',
          widgets: [
            {
              id: 'wdg-a',
              type: 'text',
              title: 'A',
              source: {
                mode: 'url',
                where: { op: 'and', rules: [{ param: 'person', property: 'id' }] },
              },
            },
            { id: 'wdg-b', type: 'text', title: 'B' },
          ],
        },
      ],
    },
    'sources/people.json': {
      version: 1,
      items: [{ id: 'itm-ada1', name: 'Ada' }],
    },
    'sources/people.schema.json': {
      version: 1,
      title: 'name',
      properties: [{ key: 'name', type: 'text', label: 'Name' }],
    },
  });
  const schema = widgetSourceLiveSchema(live, F, '/sections/0/widgets/1', ['people']);
  const main = schema.fields.find((f) => f.pointer === '/main');
  assert.equal(main.ptr, '/main');
  assert.equal(main.widgetPtr, '/sections/0/widgets/1');
  writeFormField(live, main, true);
  assert.equal(live.get(F, '/main'), 'wdg-b');
  assert.deepEqual(live.get(F, '/sections/0/widgets/0'), {
    id: 'wdg-a',
    type: 'text',
    title: 'A',
    source: {
      mode: 'url',
      where: { op: 'and', rules: [{ param: 'person', property: 'id' }] },
    },
  });
  assert.equal(live.get(F, '/sections/0/widgets/1/id'), 'wdg-b');
  assert.equal(live.get(F, '/sections/0/widgets/1/title'), 'B');
  assert.equal(live.get(F, '/sections/0/widgets/1/source/mode'), 'url');
  writeFormField(live, main, false);
  assert.equal(live.get(F, '/main'), undefined);
  assert.equal(live.get(F, '/sections/0/widgets/0/id'), 'wdg-a');
  assert.equal(live.get(F, '/sections/0/widgets/1/id'), 'wdg-b');
  assert.equal(live.get(F, '/sections/0/widgets').length, 2);
});

test('SourceItem focus fallback scrolls the match row, not the display:contents root', async () => {
  const F = 'pages/pag-peop.json';
  const live = liveOf({
    'site.json': { version: 1, lang: 'en' },
    'routes.json': {
      version: 1,
      routes: { '/people/[person]/': { page: 'pag-peop', source: 'people' } },
    },
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-peop',
      main: 'wdg-b',
      sections: [
        {
          id: 'sec-main',
          widgets: [
            {
              id: 'wdg-b',
              type: 'text',
              title: 'B',
              source: {
                mode: 'url',
                where: { op: 'and', rules: [{ param: 'person', property: 'id' }] },
              },
            },
          ],
        },
      ],
    },
    'sources/people.json': {
      version: 1,
      items: [{ id: 'itm-ada1', name: 'Ada' }],
    },
    'sources/people.schema.json': {
      version: 1,
      title: 'name',
      properties: [{ key: 'name', type: 'text', label: 'Name' }],
    },
    'animations.json': { version: 1, animations: {}, targets: {} },
  });
  const schema = widgetSourceLiveSchema(live, F, '/sections/0/widgets/0', ['people']);
  const target = document.createElement('div');
  target.className = 'embedded-form';
  document.body.append(target);
  const scrolled = [];
  const proto = window.Element.prototype;
  const was = proto.scrollIntoView;
  proto.scrollIntoView = function scrollIntoView() {
    scrolled.push(this);
  };
  const app = mount(Form, {
    target,
    props: { schema, live, sourceIds: ['people'], transient: true },
  });
  flushSync();
  try {
    uiState.focusParam = { widget: 'wdg-b', param: 'person' };
    flushSync();
    await new Promise((r) => setTimeout(r, 20));
    flushSync();
    const root = target.querySelector('.source-item');
    const row = target.querySelector('[data-param="person"]');
    assert.ok(root);
    assert.ok(row);
    assert.equal(scrolled.includes(root), false);
    assert.ok(
      scrolled.includes(row) || scrolled.includes(row.querySelector('.select')),
      JSON.stringify(scrolled.map((el) => el.className || el.getAttribute?.('data-param'))),
    );
  } finally {
    proto.scrollIntoView = was;
    uiState.focusParam = null;
    unmount(app);
    target.remove();
  }
});
