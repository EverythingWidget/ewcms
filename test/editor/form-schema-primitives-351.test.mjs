import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule } from '../helpers/dom.mjs';
import {
  formFields,
  formSchemaProblems,
  normalizeFormSchema,
  readFormSchema,
} from '../../src/editor/forms/schema.js';
import {
  headerFormSchema,
  layoutFormSchema,
  pageSettingsFormSchema,
} from '../../src/editor/forms/panels.js';
import { writeFormField } from '../../src/editor/forms/write.js';
import { createStore } from '../../src/editor/store.js';
import { HEADER, LANG_SITE, STRINGS, THEME } from '../../src/render/content/files.js';
import layoutSchema from '../../src/editor/forms/layout.form.schema.json' with { type: 'json' };
import headerSchema from '../../src/editor/forms/header.form.schema.json' with { type: 'json' };
import pageSettingsSchema from '../../src/editor/forms/page-settings.form.schema.json' with { type: 'json' };

const GONE = [
  'buttonShape',
  'buttonHint',
  'navShape',
  'navHint',
  'listDefaults',
  'titleHead',
  'logoHead',
  'ctaHead',
  'socialHead',
  'phoneHead',
  'phoneLabels',
  'advanced',
  'noindexHint',
];

const slotsOf = (schema) =>
  formFields(schema)
    .filter((f) => f.slot)
    .map((f) => f.slot);

let Form;
let mount;
let unmount;
let flushSync;
let createLive;

before(async () => {
  globalThis.matchMedia = () => ({ matches: true });
  ({ Component: Form, mount, unmount, flushSync } = await load('fields/Form.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
});

after(() => {
  cleanup();
});

function liveOf(files) {
  const store = createStore();
  store.load(files);
  return createLive(store);
}

function mountForm(schema, live, extra = {}) {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Form, {
    target,
    props: { schema, live, transient: true, ...extra },
  });
  flushSync();
  return {
    target,
    done() {
      unmount(app);
      target.remove();
    },
  };
}

test('#351: heading, hint, and collapsible normalize and pass the schema check', () => {
  const schema = {
    id: 'demo',
    title: 'Demo',
    fields: [
      { type: 'heading', label: 'Button shape', when: { pointer: '/show', truthy: true } },
      { type: 'hint', text: 'Button text is in Theme › Typography.' },
      {
        type: 'collapsible',
        label: 'Site name',
        open: true,
        fields: [{ pointer: '/name', label: 'Site name', type: 'text' }],
      },
    ],
  };
  assert.deepEqual(formSchemaProblems(schema), []);
  const n = normalizeFormSchema(schema);
  assert.equal(n.fields[0].type, 'heading');
  assert.equal(n.fields[1].type, 'hint');
  assert.equal(n.fields[2].fields[0].pointer, '/name');
  assert.deepEqual(
    formFields(schema).map((f) => f.type || f.pointer),
    ['heading', 'hint', 'collapsible', 'text'],
  );
  assert.equal(readFormSchema(JSON.stringify(schema)).fields[2].label, 'Site name');
});

test('#351: heading, hint, and collapsible report missing label, text, or fields', () => {
  const problems = formSchemaProblems({
    id: 'demo',
    title: 'Demo',
    fields: [{ type: 'heading' }, { type: 'hint' }, { type: 'collapsible', label: 'Group' }],
  });
  assert.ok(problems.some((p) => p.includes('heading needs a "label"')));
  assert.ok(problems.some((p) => p.includes('hint needs a "text"')));
  assert.ok(problems.some((p) => p.includes('collapsible needs "fields"')));
});

test('#351: Form renders heading, hint, and collapsible nested fields, and when hides them', async () => {
  const live = liveOf({
    'pages/pag-home.json': { version: 1, kind: 'page', id: 'pag-home', name: 'Home', show: true },
  });
  const schema = {
    id: 'pag-home',
    title: 'Demo',
    save: 'pages/pag-home.json',
    fields: [
      { type: 'heading', label: 'Advanced', when: { pointer: '/show', truthy: true } },
      { type: 'hint', text: 'Noindex: search engines skip it and it leaves sitemap.xml.' },
      {
        type: 'collapsible',
        label: 'Site name',
        fields: [{ pointer: '/name', label: 'Site name', type: 'text' }],
      },
      { type: 'heading', label: 'Hidden', when: { pointer: '/show', is: false } },
    ],
  };
  const { target, done } = mountForm(schema, live);
  assert.equal(target.querySelector('.group-fields__heading')?.textContent, 'Advanced');
  assert.match(target.textContent, /Noindex: search engines skip it/);
  assert.ok(target.querySelector('.collapsible'));
  assert.ok(
    [...target.querySelectorAll('.field__label')].some((n) => n.textContent.includes('Site name')),
  );
  assert.equal(
    [...target.querySelectorAll('.group-fields__heading')].some((n) => n.textContent === 'Hidden'),
    false,
  );
  done();
});

test('#351: layout, header, and page-settings drop the 13 boilerplate slots and keep their pointers', () => {
  assert.deepEqual(slotsOf(layoutSchema), ['widths']);
  assert.deepEqual(slotsOf(headerSchema), ['socialList']);
  assert.deepEqual(slotsOf(pageSettingsSchema), ['slug', 'previews']);
  for (const schema of [layoutSchema, headerSchema, pageSettingsSchema]) {
    assert.deepEqual(formSchemaProblems(schema), []);
    for (const slot of GONE) assert.equal(slotsOf(schema).includes(slot), false, slot);
  }
  const layout = formFields(layoutSchema);
  assert.ok(layout.some((f) => f.type === 'heading' && f.label === 'Button shape'));
  assert.ok(
    layout.some((f) => f.type === 'hint' && f.text === 'Button text is in Theme › Typography.'),
  );
  assert.ok(layout.some((f) => f.pointer === '/layout/buttons/radius'));
  const header = formFields(headerSchema);
  assert.ok(header.some((f) => f.type === 'collapsible' && f.label === 'Site name'));
  assert.ok(header.some((f) => f.pointer === '/name'));
  assert.ok(header.some((f) => f.pointer === '/header/menu' && f.when?.is === 'text'));
  const page = formFields(pageSettingsSchema);
  assert.ok(page.some((f) => f.type === 'heading' && f.label === 'Advanced'));
  assert.ok(page.some((f) => f.pointer === '/meta/noindex'));
  assert.ok(page.some((f) => f.type === 'hint' && f.text.startsWith('Noindex:')));
});

test('#351: migrated layout, header, and page-settings still read and write the same JSON pointers', () => {
  const page = 'pages/pag-bbbb.json';
  const live = liveOf({
    [page]: { version: 1, kind: 'page', id: 'pag-bbbb', meta: {} },
    [THEME]: { version: 1, layout: {} },
    [HEADER]: { version: 1, menu: [] },
    [LANG_SITE]: { version: 1, name: 'North Studio' },
    [STRINGS]: { version: 1, header: { menu: 'Menu' } },
  });
  const layout = layoutFormSchema(live);
  writeFormField(
    live,
    { file: THEME, pointer: '/layout/buttons/radius', write: 'theme-layout' },
    8,
  );
  assert.equal(live.get(THEME, '/layout/buttons/radius'), 8);

  const header = headerFormSchema(live, { tab: 'elements' });
  const name = formFields(header).find((f) => f.pointer === '/name');
  assert.equal(name.file, LANG_SITE);
  writeFormField(live, { ...name, ptr: '/name' }, 'South Studio');
  assert.equal(live.get(LANG_SITE, '/name'), 'South Studio');
  const menu = formFields(header).find((f) => f.pointer === '/header/menu');
  writeFormField(live, { ...menu, file: STRINGS, ptr: '/header/menu' }, 'Open');
  assert.equal(live.get(STRINGS, '/header/menu'), 'Open');

  const settings = pageSettingsFormSchema(page, live);
  writeFormField(live, { file: page, ptr: '/meta/title', omitEmpty: true }, 'About');
  assert.equal(live.get(page, '/meta/title'), 'About');
  writeFormField(live, { file: page, ptr: '/meta/noindex', omitEmpty: true }, true);
  assert.equal(live.get(page, '/meta/noindex'), true);
  assert.equal(
    layout.fields.some((f) => f.slot === 'widths'),
    true,
  );
  assert.equal(
    settings.fields.some((f) => f.slot === 'previews'),
    true,
  );
});

test('#351: header phone labels stay hidden until the phone menu button is text', async () => {
  const live = liveOf({
    [THEME]: { version: 1, header: {} },
    [HEADER]: { version: 1, menu: [], phoneToggle: { mode: 'icon' } },
    [LANG_SITE]: { version: 1, name: 'North Studio' },
    [STRINGS]: { version: 1 },
    'header.json': { version: 1, menu: [], phoneToggle: { mode: 'icon' } },
    'lang/site.json': { version: 1, name: 'North Studio' },
    'strings.json': { version: 1 },
  });
  const icon = mountForm(headerFormSchema(live, { tab: 'elements' }), live);
  assert.equal(icon.target.textContent.includes('Menu button (phones)'), false);
  icon.done();

  live.store.set(HEADER, '/phoneToggle/mode', 'text', { source: 'panel' });
  const text = mountForm(headerFormSchema(live, { tab: 'elements' }), live);
  assert.equal(text.target.textContent.includes('Menu button (phones)'), true);
  assert.equal(text.target.textContent.includes('Close button (phones)'), true);
  text.done();
});
