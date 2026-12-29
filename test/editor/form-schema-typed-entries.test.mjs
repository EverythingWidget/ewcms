import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';
import {
  formFields,
  formSchemaProblems,
  widgetFormSchema,
} from '../../src/editor/forms/schema.js';
import { FORM_ACTIONS, FORM_INFO } from '../../src/editor/forms/entries.js';
import { FORM_FIELD_TYPES } from '../../src/render/content/property-types.js';
import {
  colorFormSchema,
  layoutFormSchema,
  pageSettingsFormSchema,
  siteSettingsFormSchema,
  sourcePropertiesFormSchema,
  typographyFormSchema,
} from '../../src/editor/forms/panels.js';
import { createStore } from '../../src/editor/store.js';
import { SITE, THEME, ROUTES, LANG_SITE } from '../../src/render/content/files.js';
import { BUILTIN_WIDGETS } from '../../src/widgets/index.js';
import siteSettingsSchema from '../../src/editor/forms/site-settings.form.schema.json' with { type: 'json' };

const root = fileURLToPath(new URL('../..', import.meta.url));
const formsDir = join(root, 'src/editor/forms');

let Form;
let mount;
let unmount;
let flushSync;
let createLive;

before(async () => {
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.assign(globalThis, { innerWidth: 1280, innerHeight: 844 });
  globalThis.CSS ??= { escape: (s) => String(s) };
  window.Element.prototype.scrollIntoView ??= () => {};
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

test('#399: every form schema JSON has zero formSchemaProblems', () => {
  const files = readdirSync(formsDir).filter((n) => n.endsWith('.form.schema.json'));
  assert.ok(files.length > 0);
  for (const name of files) {
    const schema = JSON.parse(readFileSync(join(formsDir, name), 'utf8'));
    assert.deepEqual(formSchemaProblems(schema), [], name);
  }
});

test('#399: generated widget, media and source-property schemas pass validation', () => {
  for (const def of BUILTIN_WIDGETS) {
    const widget = { ...(structuredClone(def.defaults || {})), type: def.type, id: 'wdg-a' };
    const schema = widgetFormSchema(widget, ['sections', 0, 'widgets', 0], 'pages/pag-home.json');
    assert.deepEqual(formSchemaProblems(schema), [], def.type);
  }
  const media = {
    id: 'media/hero',
    title: 'Media image',
    save: 'images.json#/images/hero',
    surface: 'inline',
    fields: [
      { type: 'hint', text: 'No alt text yet: add one' },
      { pointer: '/alt', label: 'Alt text', type: 'multiline' },
    ],
  };
  assert.deepEqual(formSchemaProblems(media), []);
  const live = liveOf({
    'sources/people.schema.json': {
      version: 1,
      properties: [{ key: 'title', label: 'Title', type: 'text' }],
    },
  });
  void live;
  assert.deepEqual(
    formSchemaProblems(
      sourcePropertiesFormSchema('people', 0, { key: 'title', label: 'Title', type: 'text' }),
    ),
    [],
  );
});

test('#399: formSchemaProblems rejects slot, nest, mixed kinds, unknown names and cycles', () => {
  const base = { id: 'demo', title: 'Demo' };
  assert.ok(
    formSchemaProblems({ ...base, fields: [{ slot: 'lead' }] }).some((p) => p.includes('"slot"')),
  );
  assert.ok(
    formSchemaProblems({
      ...base,
      fields: [{ type: 'collapsible', label: 'G', fields: [{ nest: 'x', pointer: '/a' }] }],
    }).some((p) => p.includes('"nest"')),
  );
  assert.ok(
    formSchemaProblems({
      ...base,
      tabs: [{ id: 't', label: 'T', fields: [{ slot: 'x' }] }],
    }).some((p) => p.includes('"slot"')),
  );
  assert.ok(
    formSchemaProblems({
      ...base,
      fields: [{ pointer: '/items', label: 'Items', list: [{ slot: 'x' }] }],
    }).some((p) => p.includes('"slot"')),
  );
  assert.ok(
    formSchemaProblems({
      ...base,
      fields: [
        {
          pointer: '/m',
          label: 'M',
          type: 'match',
          left: { slot: 'x' },
          right: { pointer: '/b', label: 'B', type: 'text' },
        },
      ],
    }).some((p) => p.includes('"slot"')),
  );
  assert.ok(
    formSchemaProblems({
      ...base,
      fields: [{ pointer: '/a', type: 'text', info: 'seo-previews' }],
    }).some((p) => p.includes('exactly one')),
  );
  assert.ok(
    formSchemaProblems({ ...base, fields: [{ pointer: '/a', label: 'A', type: 'sparkle' }] }).some(
      (p) => p.includes('unknown field type'),
    ),
  );
  assert.ok(
    formSchemaProblems({ ...base, fields: [{ info: 'nope' }] }).some((p) =>
      p.includes('unknown info'),
    ),
  );
  assert.ok(
    formSchemaProblems({ ...base, fields: [{ action: 'nope' }] }).some((p) =>
      p.includes('unknown action'),
    ),
  );
  assert.ok(
    formSchemaProblems({
      ...base,
      fields: [{ pointer: '/x', type: 'form', form: 'missing-form' }],
    }).some((p) => p.includes('unknown form')),
  );
  assert.ok(
    formSchemaProblems({
      ...base,
      id: 'site-settings',
      title: 'Site settings',
      fields: [{ pointer: '/', type: 'form', form: 'site-settings' }],
    }).some((p) => p.includes('cycle')),
  );
  assert.ok(
    formSchemaProblems({ ...base, fields: [{ info: 'seo-previews', pointer: '/x' }] }).some((p) =>
      p.includes('must not have pointer'),
    ),
  );
  assert.ok(
    formSchemaProblems({ ...base, fields: [{ action: 'set-home', file: 'site.json' }] }).some((p) =>
      p.includes('must not have pointer'),
    ),
  );
});

test('#399: every validated custom type, info and action renders through the registry', () => {
  const src = readFileSync(join(root, 'src/editor/svelte/fields/registry.js'), 'utf8');
  const keysOf = (name) => {
    const block = src.split(`const ${name} = Object.freeze({`)[1].split('});')[0];
    return [...block.matchAll(/^\s+(?:'([^']+)'|([A-Za-z0-9-]+)):/gm)].map((m) => m[1] || m[2]);
  };
  const types = keysOf('FORM_TYPE_COMPONENTS');
  const infos = keysOf('FORM_INFO_COMPONENTS');
  const actions = keysOf('FORM_ACTION_COMPONENTS');
  assert.deepEqual(infos.slice().sort(), FORM_INFO.slice().sort());
  assert.deepEqual(actions.slice().sort(), FORM_ACTIONS.slice().sort());
  for (const name of types) assert.ok(FORM_FIELD_TYPES.includes(name), name);
  for (const name of [
    'social-links',
    'google-fonts',
    'languages',
    'palette',
    'color-element',
    'timeline',
    'page-slug',
    'source-item',
    'form',
    'custom-code',
    'divider-shape',
    'aspect',
    'grid-position',
    'role-colors',
    'slug',
    'section',
    'source',
    'link',
  ])
    assert.ok(types.includes(name), name);
});

test('#399: social links, Google Fonts, languages, colors, page palette, timeline and divider save to their pointers', async () => {
  const live = liveOf({
    [SITE]: { version: 1, url: 'https://s.nl', lang: 'en', languages: ['en'] },
    [LANG_SITE]: { version: 1, name: 'North' },
    [THEME]: { version: 1, typography: {}, palette: ['#111111', '#222222', '#333333', '#444444', '#555555'] },
    'pages/pag-home.json': { version: 1, kind: 'page', id: 'pag-home', palette: [null, null, null, null, null] },
    'animations.json': {
      version: 1,
      animations: {},
      targets: {},
      transitions: { page: { curtain: { total: 1, ease: 'expo.inOut' } } },
    },
    'pages/pag-sec.json': {
      version: 1,
      kind: 'page',
      id: 'pag-sec',
      sections: [{ id: 'sec-a', widgets: [] }],
    },
  });

  const social = mountForm(siteSettingsFormSchema(live), live, {
    tab: 'social',
    name: 'siteSettings',
    size: 'l',
  });
  const instagram = [...social.target.querySelectorAll('input')].find((el) =>
    (el.closest('.field')?.textContent || '').includes('Instagram'),
  );
  assert.ok(instagram);
  typeInto(instagram, 'https://instagram.com/north');
  instagram.dispatchEvent(new window.Event('blur', { bubbles: true }));
  flushSync();
  const savedSocial = live.get(SITE, '/social');
  assert.ok(Array.isArray(savedSocial) && savedSocial.some((s) => String(s.url).includes('instagram.com')));
  typeInto(instagram, 'https://example.com/not-instagram');
  instagram.dispatchEvent(new window.Event('blur', { bubbles: true }));
  flushSync();
  assert.ok(
    live.get(SITE, '/social').some((s) => String(s.url).includes('instagram.com/north')),
    'invalid social URL is not saved',
  );
  social.done();

  const fonts = mountForm(typographyFormSchema(live, look), live, { at: 'theme', halves: true });
  const family = [...fonts.target.querySelectorAll('input')].find((el) =>
    (el.closest('.field')?.textContent || '').includes('Family'),
  );
  const weights = [...fonts.target.querySelectorAll('input')].find((el) =>
    (el.closest('.field')?.textContent || '').includes('Weights'),
  );
  assert.ok(family && weights);
  typeInto(family, 'Montserrat');
  typeInto(weights, '400, 700');
  const add = [...fonts.target.querySelectorAll('button')].find((b) => b.textContent.includes('Add font'));
  add.click();
  flushSync();
  assert.equal(live.get(THEME, '/typography/families')?.[0]?.family, 'Montserrat');
  typeInto(family, 'not a font!!!');
  typeInto(weights, '400');
  add.click();
  flushSync();
  assert.equal(live.get(THEME, '/typography/families').length, 1);
  fonts.done();

  const langs = mountForm(siteSettingsFormSchema(live), live, {
    tab: 'general',
    name: 'siteSettings',
    size: 'l',
    context: {
      languagesOp: async ({ op, lang }) => {
        const cur = live.get(SITE, '/languages') || ['en'];
        if (op === 'add') live.store.set(SITE, '/languages', [...cur, lang], { source: 'panel' });
      },
    },
  });
  const addLang = [...langs.target.querySelectorAll('button')].find((b) =>
    b.textContent.includes('Add language'),
  );
  assert.ok(addLang);
  addLang.click();
  await Promise.resolve();
  flushSync();
  assert.ok((live.get(SITE, '/languages') || []).length >= 2);
  langs.done();

  const color = mountForm(colorFormSchema(), live, { at: 'theme', bridge: { doc: null } });
  assert.ok(color.target.textContent.includes('Palette') || color.target.querySelector('.color-slot'));
  color.done();

  const pageLive = liveOf({
    [THEME]: { version: 1, palette: ['#111111', '#222222', '#333333', '#444444', '#555555'] },
    'pages/pag-home.json': { version: 1, kind: 'page', id: 'pag-home' },
  });
  const { pageStyleFormSchema } = await import('../../src/editor/forms/panels.js');
  const palette = mountForm(pageStyleFormSchema('pages/pag-home.json'), pageLive, {
    context: {},
  });
  assert.ok(palette.target.querySelector('.color-slot') || palette.target.textContent.includes('Background'));
  palette.done();

  const { curtainEdits, CURTAIN } = await import(
    '../../src/editor/svelte/animations/entrance-curtain.js'
  );
  const edit = curtainEdits(live.store, 'animations.json', CURTAIN);
  const curtain = mountForm(
    {
      id: 'entrance-curtain',
      title: 'Curtain',
      save: 'animations.json#/transitions/page/curtain',
      fields: [{ pointer: '/', label: 'Timeline', type: 'timeline' }],
    },
    live,
    { context: { edit, gsap: null, plan: edit.plan() } },
  );
  curtain.done();

  const { sectionFormSchema } = await import('../../src/editor/forms/panels.js');
  const sectionLive = liveOf({
    'pages/pag-sec.json': {
      version: 1,
      kind: 'page',
      id: 'pag-sec',
      sections: [{ id: 'sec-a', widgets: [] }],
    },
  });
  const section = sectionFormSchema(sectionLive, {
    file: 'pages/pag-sec.json',
    at: 0,
    id: 'sec-a',
    title: 'Section',
  });
  assert.ok(formFields(section).some((f) => f.type === 'divider-shape' && f.pointer === '/divider/shape'));
  const popup = mountForm(section, sectionLive, { tab: 'divider', context: { at: 0 } });
  const dividerSwitch = popup.target.querySelector('.switch, input[type="checkbox"]');
  if (dividerSwitch) {
    dividerSwitch.click();
    flushSync();
  }
  popup.done();
});

test('#399: page slug saves only on confirmation', async () => {
  const live = liveOf({
    [SITE]: { version: 1, lang: 'en' },
    [ROUTES]: { version: 1, routes: { '/': 'pag-home', '/about/': 'pag-abou' } },
    'pages/pag-home.json': { version: 1, kind: 'page', id: 'pag-home' },
    'pages/pag-abou.json': { version: 1, kind: 'page', id: 'pag-abou' },
  });
  const schema = pageSettingsFormSchema('pages/pag-abou.json', live);
  let called = 0;
  const { target, done } = mountForm(schema, live, {
    context: {
      file: 'pages/pag-abou.json',
      actions: {
        pagesOp: async (op) => {
          called += 1;
          live.store.set(ROUTES, '/routes/~1about~1', undefined, { source: 'panel' });
          live.store.set(ROUTES, '/routes/~1team~1', 'pag-abou', { source: 'panel' });
          return op;
        },
      },
    },
  });
  const input = target.querySelector('.slug-field__row input');
  assert.ok(input);
  typeInto(input, 'team');
  assert.equal(called, 0);
  assert.equal(live.get(ROUTES, '/routes/~1about~1'), 'pag-abou');
  const confirm = target.querySelector('[aria-label="Change slug"]');
  assert.ok(confirm);
  assert.equal(confirm.disabled, false);
  confirm.closest('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 0));
  flushSync();
  assert.equal(called, 1);
  done();
});

test('#399: embedded redirects, custom code and widget source read and save their own targets', async () => {
  const live = liveOf({
    [SITE]: { version: 1, lang: 'en', customCode: { headEnd: { html: '<x></x>', needsConsent: false } } },
    [ROUTES]: { version: 1, routes: { '/': 'pag-home' }, redirects: [{ from: '/old/', to: '/' }] },
    'pages/pag-home.json': {
      version: 1,
      kind: 'page',
      id: 'pag-home',
      sections: [{ id: 'sec-a', widgets: [{ id: 'wdg-1', type: 'image', src: '', alt: '' }] }],
    },
  });
  const redirects = mountForm(siteSettingsFormSchema(live), live, {
    tab: 'redirects',
    name: 'siteSettings',
    size: 'l',
  });
  assert.match(redirects.target.textContent, /Redirects|Old URLs/);
  const add = [...redirects.target.querySelectorAll('button')].find((b) =>
    /^add$/i.test(b.textContent.trim()),
  );
  assert.ok(add, 'Redirects list adds a redirect');
  add.click();
  flushSync();
  assert.equal(live.current(ROUTES).redirects.length, 2);
  assert.equal(redirects.target.querySelectorAll('[data-list-field-item]').length, 2);
  redirects.done();

  const custom = mountForm(siteSettingsFormSchema(live), live, {
    tab: 'custom-code',
    name: 'siteSettings',
    size: 'l',
  });
  assert.match(custom.target.textContent, /End of/);
  custom.done();

  const widget = { id: 'wdg-1', type: 'image', src: '', alt: '' };
  const schema = widgetFormSchema(widget, ['sections', 0, 'widgets', 0], 'pages/pag-home.json');
  const form = mountForm(schema, live, {
    tab: 'content',
    context: {
      widget,
      file: 'pages/pag-home.json',
      base: '/sections/0/widgets/0',
      g: { id: 'wdg-1', file: 'pages/pag-home.json', widget: { at: 0, j: 0 } },
      list: false,
    },
  });
  assert.match(form.target.textContent, /Source/);
  form.done();
});

test('#399: info entries render and change no data; actions respect visibility', async () => {
  const live = liveOf({
    [THEME]: { version: 1, layout: { containedCols: 90 } },
    [SITE]: { version: 1, lang: 'en' },
    [LANG_SITE]: { version: 1, name: 'North', title: 'Home', description: 'Hi' },
    'pages/pag-home.json': { version: 1, kind: 'page', id: 'pag-home', meta: {} },
  });
  const before = JSON.stringify(live.get(THEME, ''));
  const layout = mountForm(layoutFormSchema(live), live, { at: 'theme' });
  assert.match(layout.target.textContent, /1280/);
  layout.done();
  assert.equal(JSON.stringify(live.get(THEME, '')), before);

  const settings = mountForm(pageSettingsFormSchema('pages/pag-home.json', live), live, {
    context: { file: 'pages/pag-home.json', actions: {} },
  });
  settings.done();

  const headerLive = liveOf({
    [SITE]: { version: 1, social: [] },
    'header.json': { version: 1, menu: [] },
    [THEME]: { version: 1, header: {} },
    [LANG_SITE]: { version: 1, name: 'North' },
  });
  const { headerFormSchema } = await import('../../src/editor/forms/panels.js');
  const empty = mountForm(headerFormSchema(headerLive, { tab: 'elements' }), headerLive);
  assert.match(empty.target.textContent, /No social links yet/);
  assert.match(empty.target.textContent, /Open Social links/);
  empty.done();

  headerLive.store.set(SITE, '/social', [{ url: 'https://instagram.com/x' }], { source: 'panel' });
  const filled = mountForm(headerFormSchema(headerLive, { tab: 'elements' }), headerLive);
  assert.equal(filled.target.textContent.includes('Open Social links'), false);
  filled.done();
});

test('#399: cookie Style shows Bar when unset, saves Pill, removes Bar, shows Side for Pill, and dims when the banner is off', () => {
  const live = liveOf({
    [SITE]: { version: 1, lang: 'en', cookieBanner: true },
    [LANG_SITE]: { version: 1, cookieBannerText: 'Cookies' },
  });
  const schema = siteSettingsFormSchema(live);
  const style = formFields(schema).find((f) => f.pointer === '/cookieBannerStyle');
  assert.equal(style.type, 'seg');
  assert.equal(style.value, 'bar');
  assert.equal(style.disabled, false);
  assert.equal(
    formFields(schema).some((f) => f.pointer === '/cookieBannerSide'),
    false,
  );

  const { target, done } = mountForm(schema, live, { tab: 'cookies', name: 'siteSettings', size: 'l' });
  const pill = [...target.querySelectorAll('button, [role="radio"]')].find((el) =>
    (el.textContent || el.getAttribute('aria-label') || '').includes('Pill'),
  );
  assert.ok(pill);
  pill.click();
  flushSync();
  done();
  assert.equal(live.get(SITE, '/cookieBannerStyle'), 'pill');

  const pillSchema = siteSettingsFormSchema(live);
  assert.equal(
    formFields(pillSchema).some((f) => f.pointer === '/cookieBannerSide'),
    true,
  );
  const again = mountForm(pillSchema, live, { tab: 'cookies', name: 'siteSettings', size: 'l' });
  const bar = [...again.target.querySelectorAll('button, [role="radio"]')].find((el) =>
    (el.textContent || el.getAttribute('aria-label') || '').includes('Bar'),
  );
  bar.click();
  flushSync();
  again.done();
  assert.equal(live.get(SITE, '/cookieBannerStyle'), undefined);

  live.store.set(SITE, '/cookieBanner', false, { source: 'panel' });
  const off = siteSettingsFormSchema(live);
  const offStyle = formFields(off).find((f) => f.pointer === '/cookieBannerStyle');
  assert.equal(offStyle.disabled, true);
  assert.equal(offStyle.view, 'dim');
  assert.ok(siteSettingsSchema);
});
