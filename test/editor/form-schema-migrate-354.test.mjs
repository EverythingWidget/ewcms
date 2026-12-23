import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';
import { formFields, formSchemaProblems } from '../../src/editor/forms/schema.js';
import {
  listLeadFormSchema,
  templateWidgetFormSchema,
  widgetSourceFormSchema,
} from '../../src/editor/forms/panels.js';
import { writeFormField } from '../../src/editor/forms/write.js';
import { createStore } from '../../src/editor/store.js';
import { cloneTemplate } from '../../src/widgets/list/presets.js';
import { templateFile } from '../../src/render/content/files.js';
import { readContentDir } from '../../src/cli/content.mjs';
import { SITE_B } from '../helpers/toolbar-mount.mjs';
import templateWidgetSchema from '../../src/editor/forms/template-widget.form.schema.json' with { type: 'json' };
import listLeadSchema from '../../src/editor/forms/list-lead.form.schema.json' with { type: 'json' };
import widgetSourceSchema from '../../src/editor/forms/widget-source.form.schema.json' with { type: 'json' };

const formsDir = fileURLToPath(new URL('../../src/editor/forms/', import.meta.url));
const virtualConfig = fileURLToPath(
  new URL('../../node_modules/virtual:editor-config', import.meta.url),
);

let mount;
let unmount;
let flushSync;
let createLive;
let TemplateWidgetFields;
let ListLead;
let WidgetSource;
let contentGroups;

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
  window.Element.prototype.scrollIntoView ??= () => {};
  window.HTMLElement.prototype.scrollIntoView ??= () => {};
  ({ mount, unmount, flushSync } = await load('fields/Form.svelte'));
  ({ Component: TemplateWidgetFields } = await load('templates/TemplateWidgetFields.svelte'));
  ({ Component: ListLead } = await load('widgets/ListLead.svelte'));
  ({ Component: WidgetSource } = await load('widgets/WidgetSource.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
  ({ contentGroups } = await loadModule('fields/content-groups.js'));
  await loadModule('ui.svelte.js');
});

after(() => {
  cleanup();
});

function liveOf(files) {
  const store = createStore();
  store.load(files);
  return { store, live: createLive(store) };
}

function labelsOf(target) {
  return [...target.querySelectorAll('.field__label, .field__name')].map((n) =>
    n.textContent.replace(/\s+/g, ' ').trim(),
  );
}

test('#354: hybrid form schemas declare missing, sub, showOnly, rest, and hint', () => {
  for (const [name, schema] of [
    ['template-widget', templateWidgetSchema],
    ['list-lead', listLeadSchema],
    ['widget-source', widgetSourceSchema],
  ]) {
    assert.deepEqual(formSchemaProblems(schema), [], name);
    assert.ok(formFields(schema).length > 0, name);
  }
  assert.ok(formFields(templateWidgetSchema).some((f) => f.pointer === '/config/missing'));
  assert.ok(formFields(templateWidgetSchema).some((f) => f.pointer === '/sub'));
  assert.ok(formFields(listLeadSchema).some((f) => f.pointer === '/config/showOnly' && f.type === 'match'));
  assert.ok(formFields(listLeadSchema).some((f) => f.slot === 'templateActions'));
  assert.ok(formFields(widgetSourceSchema).some((f) => f.slot === 'rest'));
  assert.ok(formFields(widgetSourceSchema).some((f) => f.type === 'hint'));
  assert.equal(existsSync(join(formsDir, 'template-widget.form.schema.json')), true);
});

test('#354: TemplateWidgetFields renders missing, fields, and Sub-page from the form schema', async () => {
  const files = structuredClone(readContentDir(SITE_B));
  const tpl = cloneTemplate(
    { templates: files['templates'] || {}, sources: {}, pages: {} },
    'people',
    'preset:card',
  );
  const widgets = tpl.sections[0].widgets;
  const buttonIndex = widgets.length;
  widgets.push({
    id: 'wdg-view',
    type: 'button',
    role: 'button',
    label: 'View',
    layout: { base: { col: 1, span: 40, link: { to: widgets.at(-1).id, gap: 3 } } },
    config: {},
    itemLink: true,
  });
  tpl.preview = { from: 'people', columns: 3 };
  const file = templateFile('tpl-card');
  const { store, live } = liveOf({ ...files, [file]: tpl });
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(TemplateWidgetFields, {
    target,
    props: { live, bridge: null, file, j: buttonIndex },
  });
  flushSync();
  const schema = templateWidgetFormSchema(file, `/sections/0/widgets/${buttonIndex}`, widgets[buttonIndex], {
    live,
  });
  assert.deepEqual(formSchemaProblems(schema), []);
  assert.ok(schema.fields.some((f) => f.pointer === '/config/missing'));
  assert.ok(schema.fields.some((f) => f.pointer === '/sub'));
  assert.ok(schema.fields.some((f) => f.pointer === '/config/link'));
  const labels = labelsOf(target);
  assert.ok(labels.some((l) => l.includes('When a value is missing')), labels.join(' | '));
  assert.ok(labels.some((l) => l.includes('Sub-page')), labels.join(' | '));
  assert.ok(target.querySelector('[data-edit$="/config/missing"]'));
  assert.ok(target.querySelector('[data-edit$="/sub"]'));
  assert.ok(target.querySelector('[data-edit$="/config/link"]'));
  writeFormField(
    live,
    schema.fields.find((f) => f.pointer === '/config/missing'),
    'hide',
  );
  assert.equal(store.current[file].sections[0].widgets[buttonIndex].config.missing, 'hide');
  writeFormField(live, schema.fields.find((f) => f.pointer === '/sub'), '');
  unmount(app);
  target.remove();
});

test('#354: ListLead renders Show only from the form schema and writes showOnly', async () => {
  const F = 'pages/pag-list.json';
  const BASE = '/sections/0/widgets/0';
  const { store, live } = liveOf({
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
    'sources/people.json': {
      version: 1,
      items: [
        { id: 'itm-a', name: 'Ada', role: 'Designer' },
        { id: 'itm-b', name: 'Bea', role: 'Photographer' },
      ],
    },
    'sources/people.schema.json': {
      version: 1,
      properties: [
        { key: 'name', type: 'text', label: 'Name' },
        { key: 'role', type: 'text', label: 'Role' },
      ],
    },
    'animations.json': { version: 1, animations: {}, targets: {} },
  });
  const g = contentGroups(store, { doc: null, editFields: () => [] }, { kind: 'page', file: F }).find(
    (x) => x.id === 'wid-list',
  );
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(ListLead, {
    target,
    props: {
      g,
      live,
      base: BASE,
      list: true,
      shown: { source: 'people', items: store.current['sources/people.json'].items },
      sourceIds: ['people'],
      onsource() {},
    },
  });
  flushSync();
  const schema = listLeadFormSchema(F, BASE, 'preset:card', [['preset:card', 'Card']], live);
  assert.deepEqual(formSchemaProblems(schema), []);
  const showOnly = schema.fields.find((f) => f.pointer === '/config/showOnly');
  assert.equal(showOnly.type, 'match');
  assert.equal(showOnly.left.pointer, '/config/showOnly/property');
  assert.equal(showOnly.right.pointer, '/config/showOnly/value');
  assert.match(target.textContent, /Show only items where/);
  writeFormField(live, { ...showOnly.left, file: F, ptr: `${BASE}/config/showOnly/property` }, 'role');
  assert.deepEqual(store.current[F].sections[0].widgets[0].config.showOnly, { property: 'role' });
  writeFormField(
    live,
    { ...showOnly.right, file: F, ptr: `${BASE}/config/showOnly/value` },
    'Designer',
  );
  assert.deepEqual(store.current[F].sections[0].widgets[0].config.showOnly, {
    property: 'role',
    value: 'Designer',
  });
  unmount(app);
  target.remove();
});

test('#354: WidgetSource renders the main hint from the form schema', async () => {
  const F = 'pages/pag-team.json';
  const BASE = '/sections/0/widgets/0';
  const { store, live } = liveOf({
    'routes.json': { version: 1, routes: { '/team/[person]/': 'pag-team' } },
    [F]: {
      version: 1,
      kind: 'page',
      id: 'pag-team',
      main: 'wid-team',
      sections: [
        {
          id: 'sec-team',
          widgets: [{ id: 'wid-team', type: 'text', title: 'Hello', source: { mode: 'url' } }],
        },
      ],
    },
    'animations.json': { version: 1, animations: {}, targets: {} },
  });
  const g = contentGroups(store, { doc: null, editFields: () => [] }, { kind: 'page', file: F }).find(
    (x) => x.id === 'wid-team',
  );
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(WidgetSource, {
    target,
    props: { g, live, base: BASE, list: false, shown: null, sourceIds: [], onsource() {} },
  });
  flushSync();
  const schema = widgetSourceFormSchema({
    file: F,
    base: BASE,
    mode: 'url',
    options: [['url', 'From URL']],
    main: true,
    showMain: true,
    hint: { text: 'A page per item · 0 pages built', warn: false },
  });
  assert.deepEqual(formSchemaProblems(schema), []);
  assert.ok(schema.fields.some((f) => f.type === 'hint'));
  assert.ok(schema.fields.some((f) => f.slot === 'rest'));
  assert.match(target.textContent, /No pages are built|A page per item|Off:/);
  assert.ok(target.querySelector('.widget-source__hint'));
  unmount(app);
  target.remove();
});
