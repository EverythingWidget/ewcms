import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';
import { formFields, formSchemaProblems } from '../../src/editor/forms/schema.js';
import {
  colorFormSchema,
  menuItemFormSchema,
  newSourceFormSchema,
  siteSettingsFormSchema,
  sourcePropertiesFormSchema,
  typographyFormSchema,
} from '../../src/editor/forms/panels.js';
import { writeFormField } from '../../src/editor/forms/write/index.js';
import { createStore } from '../../src/editor/store.js';
import {
  HEADER,
  LANG_HEADER,
  LANG_SITE,
  SITE,
  THEME,
  schemaFile,
} from '../../src/render/content/files.js';
import siteSettingsSchema from '../../src/editor/forms/site-settings.form.schema.json' with { type: 'json' };
import menuItemSchema from '../../src/editor/forms/menu-item.form.schema.json' with { type: 'json' };
import typographySchema from '../../src/editor/forms/typography.form.schema.json' with { type: 'json' };
import sourcePropertiesSchema from '../../src/editor/forms/source-properties.form.schema.json' with { type: 'json' };
import newSourceSchema from '../../src/editor/forms/new-source.form.schema.json' with { type: 'json' };
import colorSchema from '../../src/editor/forms/color.form.schema.json' with { type: 'json' };

const virtualConfig = fileURLToPath(
  new URL('../../node_modules/virtual:editor-config', import.meta.url),
);

let Form;
let mount;
let unmount;
let flushSync;
let createLive;
let ui;

before(async () => {
  if (!existsSync(virtualConfig)) mkdirSync(virtualConfig);
  if (!existsSync(join(virtualConfig, 'index.js'))) {
    writeFileSync(
      join(virtualConfig, 'package.json'),
      '{"name":"virtual:editor-config","main":"index.js"}',
    );
    writeFileSync(join(virtualConfig, 'index.js'), 'export default { fonts: [] };');
  }
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.assign(globalThis, { innerWidth: 1280, innerHeight: 844 });
  globalThis.CSS ??= { escape: (s) => String(s) };
  window.Element.prototype.scrollIntoView ??= () => {};
  globalThis.addEventListener ??= () => {};
  globalThis.removeEventListener ??= () => {};
  ({ Component: Form, mount, unmount, flushSync } = await load('fields/Form.svelte'));
  ({ createLive } = await loadModule('state/live.svelte.js'));
  ({ ui } = await loadModule('ui.svelte.js'));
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

function labelsOf(target) {
  return [...target.querySelectorAll('.field__label')].map((n) =>
    n.textContent.replace(/\s+/g, ' ').trim(),
  );
}

function typeInto(input, value) {
  input.value = value;
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  input.dispatchEvent(new window.Event('change', { bubbles: true }));
  flushSync();
}

const look = {
  fontOptions: [],
  rolePlaceholder: () => 'The theme has none',
  roleReset: () => ({ on: false, label: 'Use the theme’s', title: 'Use the theme’s', run() {} }),
  fontPlaceholder: () => 'The theme has none',
  fallback: () => undefined,
  typeReset: () => ({ on: false, label: 'Use the theme’s', title: 'Use the theme’s', run() {} }),
  clear() {},
};

test('#352: migrated form schemas declare fields and pass the schema check', () => {
  for (const [name, schema] of [
    ['site-settings', siteSettingsSchema],
    ['menu-item', menuItemSchema],
    ['typography', typographySchema],
    ['source-properties', sourcePropertiesSchema],
    ['new-source', newSourceSchema],
    ['color', colorSchema],
  ]) {
    assert.deepEqual(formSchemaProblems(schema), [], name);
    assert.ok(formFields(schema).length > 0, name);
  }
  assert.ok(formFields(siteSettingsSchema).some((f) => f.type === 'languages' && f.pointer === '/languages'));
  assert.ok(formFields(siteSettingsSchema).some((f) => f.type === 'social-links' && f.pointer === '/social'));
  assert.ok(formFields(siteSettingsSchema).some((f) => f.type === 'form' && f.form === 'redirects'));
  assert.ok(formFields(siteSettingsSchema).some((f) => f.pointer === '/cookieBannerStyle' && f.type === 'seg'));
  assert.ok(formFields(siteSettingsSchema).some((f) => f.type === 'form' && f.form === 'custom-code'));
  assert.deepEqual(
    formFields(menuItemSchema)
      .filter((f) => f.action)
      .map((f) => f.action),
    ['set-home'],
  );
  assert.ok(formFields(typographySchema).some((f) => f.action === 'typography-preview'));
  assert.ok(formFields(typographySchema).some((f) => f.type === 'google-fonts'));
  assert.deepEqual(
    formFields(colorSchema).map((f) => [f.pointer, f.type]),
    [
      ['/palette', 'palette'],
      ['/roleColors', 'color-element'],
      ['/roleColorsName', 'role-colors'],
    ],
  );
  assert.ok(
    formFields(siteSettingsSchema).some((f) => f.pointer === '/name' && f.label === 'Site name'),
  );
  assert.ok(formFields(menuItemSchema).some((f) => f.pointer === '/label' && f.label === 'Label'));
  assert.ok(formFields(typographySchema).some((f) => f.pointer === '/typography/title/min'));
  assert.ok(
    formFields(sourcePropertiesSchema).some((f) => f.pointer === '/label' && f.label === 'Label'),
  );
  assert.ok(formFields(newSourceSchema).some((f) => f.pointer === '/name' && f.label === 'Name'));
});

test('#352: site settings Form renders schema fields and writes the same JSON pointers', async () => {
  const live = liveOf({
    [SITE]: { version: 1, url: 'https://s.nl', lang: 'nl', country: 'NL' },
    [LANG_SITE]: { version: 1, name: 'North Studio', title: 'Home' },
  });
  const schema = siteSettingsFormSchema(live);
  const general = mountForm(schema, live, { tab: 'general', name: 'siteSettings', size: 'l' });
  assert.ok(labelsOf(general.target).some((l) => l.startsWith('Site name')));
  assert.ok(labelsOf(general.target).some((l) => l === 'Language' || l === 'Default language'));
  const name = general.target.querySelector(`[data-edit="${LANG_SITE}#/name"] input`);
  assert.ok(name);
  typeInto(name, 'South Studio');
  assert.equal(live.get(LANG_SITE, '/name'), 'South Studio');
  general.done();

  const seo = mountForm(schema, live, { tab: 'seo', name: 'siteSettings', size: 'l' });
  const title = seo.target.querySelector(`[data-edit="${LANG_SITE}#/title"] input`);
  typeInto(title, 'Welcome');
  assert.equal(live.get(LANG_SITE, '/title'), 'Welcome');
  seo.done();

  writeFormField(live, { file: SITE, pointer: '/lang', ptr: '/lang', write: 'site-setting' }, 'en');
  assert.equal(live.get(SITE, '/lang'), 'en');
  writeFormField(
    live,
    { file: SITE, pointer: '/mediaUrl', ptr: '/mediaUrl', write: 'site-setting' },
    ' https://photos.example ',
  );
  assert.equal(live.get(SITE, '/mediaUrl'), 'https://photos.example');
});

test('#352: menu item Form renders schema fields and writes the same JSON pointers', () => {
  const live = liveOf({
    [HEADER]: { version: 1, menu: [{ id: 'mn-abou', page: 'pag-abou' }] },
    [LANG_HEADER]: { version: 1, labels: { 'mn-abou': 'About' } },
  });
  const entry = live.get(HEADER, '/menu/0');
  const schema = menuItemFormSchema(live, { path: [0], entry, sources: ['people'] });
  const { done } = mountForm(schema, live, {
    context: { path: [0] },
  });
  const root = document.body;
  assert.ok(labelsOf(root).some((l) => l.startsWith('Label')));
  assert.match(root.textContent, /Link/);
  assert.match(root.textContent, /Dropdown: the items of/);
  const label = root.querySelector(`[data-edit="${LANG_HEADER}#/labels/mn-abou"] input`);
  assert.ok(label);
  typeInto(label, 'About us');
  assert.equal(live.get(LANG_HEADER, '/labels/mn-abou'), 'About us');
  writeFormField(live, { pointer: '/items', write: 'menu-items' }, 'people', { path: [0] });
  assert.equal(live.get(HEADER, '/menu/0/items'), 'people');
  writeFormField(live, { pointer: '/', write: 'menu-link' }, { href: '/about/' }, { path: [0] });
  assert.equal(live.get(HEADER, '/menu/0/href'), '/about/');
  done();
});

test('#352: typography Form renders schema fields and writes the same JSON pointers', () => {
  const live = liveOf({ [THEME]: { version: 1, typography: { title: { min: 28 } } } });
  const schema = typographyFormSchema(live, look);
  const { target, done } = mountForm(schema, live, { at: 'theme', halves: true });
  assert.ok(target.textContent.includes('Display font'));
  assert.ok(target.textContent.includes('Navigation text'));
  assert.ok(target.querySelector(`[data-edit="${THEME}#/typography/title/min"]`));
  assert.ok(target.querySelector(`[data-edit="${THEME}#/typography/buttons/size"]`));
  writeFormField(live, { pointer: '/typography/title/min', write: 'theme-typography' }, 32);
  assert.equal(live.get(THEME, '/typography/title/min'), 32);
  writeFormField(
    live,
    { pointer: '/typography/nav/letterSpacing', write: 'theme-typography' },
    0.03,
  );
  assert.equal(live.get(THEME, '/typography/nav/letterSpacing'), 0.03);
  done();
});

test('#352: source properties and new source Forms render schema fields and write the same JSON pointers', () => {
  const file = schemaFile('people');
  const live = liveOf({
    [file]: {
      version: 1,
      properties: [{ key: 'title', label: 'Title', type: 'text' }],
    },
    'new-source.json': { name: '' },
  });
  const props = mountForm(
    sourcePropertiesFormSchema('people', 0, { key: 'title', label: 'Title', type: 'text' }),
    live,
  );
  assert.ok(labelsOf(props.target).some((l) => l.startsWith('Label')));
  assert.ok(labelsOf(props.target).some((l) => l.startsWith('Type')));
  const label = props.target.querySelector(`[data-edit="${file}#/properties/0/label"] input`);
  typeInto(label, 'Name');
  assert.equal(live.get(file, '/properties/0/label'), 'Name');
  props.done();

  const created = mountForm(newSourceFormSchema(), live);
  assert.ok(labelsOf(created.target).some((l) => l.startsWith('Name')));
  const name = created.target.querySelector('[data-edit="new-source.json#/name"] input');
  typeInto(name, 'Treatments');
  assert.equal(live.get('new-source.json', '/name'), 'Treatments');
  created.done();
});

test('#352: Site settings, Theme, Header, Sources, and New source render controls from Form', async () => {
  const live = liveOf({
    [SITE]: { version: 1, lang: 'en' },
    [LANG_SITE]: { version: 1, name: 'North Studio' },
    [THEME]: { version: 1 },
    [HEADER]: { version: 1, menu: [{ id: 'mn-abou', href: '/about/' }] },
    [LANG_HEADER]: { version: 1, labels: { 'mn-abou': 'About' } },
    [schemaFile('people')]: {
      version: 1,
      properties: [{ key: 'title', label: 'Title', type: 'text' }],
    },
    'sources/people.json': { version: 1, items: [] },
  });

  const site = await load('site-settings/SiteSettingsPanel.svelte');
  const siteTarget = document.createElement('div');
  document.body.append(siteTarget);
  const siteApp = mount(site.Component, { target: siteTarget, props: { live, actions: [] } });
  flushSync();
  assert.ok(labelsOf(siteTarget).some((l) => l.startsWith('Site name')));
  unmount(siteApp);
  siteTarget.remove();

  ui.themeElement = 'typography';
  const theme = await load('theme/ThemePanel.svelte');
  const themeTarget = document.createElement('div');
  document.body.append(themeTarget);
  const themeApp = mount(theme.Component, {
    target: themeTarget,
    props: { live, bridge: {}, actions: { showSpecimen() {} } },
  });
  flushSync();
  assert.ok(themeTarget.querySelector(`[data-edit="${THEME}#/typography/fonts/display"]`));
  unmount(themeApp);
  themeTarget.remove();

  ui.pages = [{ kind: 'page', pid: 'pag-abou', title: 'about', path: '/about/' }];
  const header = await load('content/HeaderPart.svelte');
  const headerTarget = document.createElement('div');
  document.body.append(headerTarget);
  const headerApp = mount(header.Component, {
    target: headerTarget,
    props: { live, actions: {}, tab: 'menu' },
  });
  const { openMenuItem, closeMenuItem } = await loadModule('state/ui.svelte.js');
  openMenuItem([0]);
  flushSync();
  assert.ok(
    [...document.querySelectorAll('.field__label')].some((n) => n.textContent.includes('Label')),
  );
  closeMenuItem();
  unmount(headerApp);
  headerTarget.remove();

  const props = await load('sources/SourceProperties.svelte');
  const propsTarget = document.createElement('div');
  document.body.append(propsTarget);
  const propsApp = mount(props.Component, {
    target: propsTarget,
    props: {
      pane: 'detail',
      live,
      file: 'sources/people.json',
      narrow: false,
      openDetail() {},
      propAt: 0,
      adding: false,
      confirmingProp: false,
    },
  });
  flushSync();
  assert.ok(labelsOf(propsTarget).some((l) => l.startsWith('Label')));
  unmount(propsApp);
  propsTarget.remove();

  const created = await load('sources/NewSourceForm.svelte');
  const createdTarget = document.createElement('div');
  document.body.append(createdTarget);
  const createdApp = mount(created.Component, {
    target: createdTarget,
    props: { oncreate() {}, oncancel() {} },
  });
  flushSync();
  assert.ok(labelsOf(createdTarget).some((l) => l.startsWith('Name')));
  unmount(createdApp);
  createdTarget.remove();
});

test('#352: AnimLibrary renders without an empty Form wrapper', async () => {
  const live = liveOf({
    'animations.json': { version: 1, animations: { 'fade-up': { type: 'fade' } }, targets: {} },
  });
  ui.library.name = '';
  const {
    Component,
    mount: mountLib,
    unmount: unmountLib,
    flushSync: flushLib,
  } = await load('animations/AnimLibrary.svelte');
  const target = document.createElement('div');
  document.body.append(target);
  const app = mountLib(Component, {
    target,
    props: {
      live,
      bridge: { replay() {} },
      cfg: { animations: { 'fade-up': { type: 'fade' } }, targets: {} },
      items: [],
      sections: [],
      gsap: {},
    },
  });
  flushLib();
  assert.equal(target.querySelector('.form'), null);
  assert.ok(target.querySelector('.anim-library'));
  assert.match(target.textContent, /fade-up/);
  unmountLib(app);
  target.remove();
});

test('#352: color Form keeps palette, role colors and the role-colors name', () => {
  assert.deepEqual(
    colorFormSchema().fields.map((f) => [f.pointer, f.type]),
    [
      ['/palette', 'palette'],
      ['/roleColors', 'color-element'],
      ['/roleColorsName', 'role-colors'],
    ],
  );
});
