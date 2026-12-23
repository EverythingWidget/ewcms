import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formFields, formSchemaProblems } from '../../src/editor/forms/schema.js';
import {
  addMotionProp,
  animEditorFormSchema,
  colorFormSchema,
  curtainFormSchema,
  curtainStepsFormSchema,
  customCodeFormSchema,
  entranceFadeFormSchema,
  entrancePageCurtainFormSchema,
  headerFormSchema,
  layoutFormSchema,
  listLeadFormSchema,
  menuItemFormSchema,
  motionAddOptions,
  motionDefaultsFormSchema,
  motionGroupsFormSchema,
  newSourceFormSchema,
  pageSettingsFormSchema,
  pageSlugFormSchema,
  pageStyleFormSchema,
  redirectsFormSchema,
  scrollBackdropFormSchema,
  sectionFormSchema,
  siteSettingsFormSchema,
  sourcePropertiesFormSchema,
  templateColsFormSchema,
  templateWidgetFormSchema,
  typographyFormSchema,
  widgetMotionFormSchema,
  widgetSourceFormSchema,
} from '../../src/editor/forms/panels.js';
import { createStore } from '../../src/editor/store.js';
import { createLive } from '../../src/editor/svelte/state/live.svelte.js';
import {
  HEADER,
  LANG_HEADER,
  LANG_SITE,
  ROUTES,
  SITE,
  THEME,
} from '../../src/render/content/files.js';
import { animationModel } from '../../src/editor/svelte/animations/motion.js';
import { curtainEdits, CURTAIN } from '../../src/editor/svelte/animations/entrance-curtain.js';
import { ANIMATIONS } from '../../src/render/content/files.js';
import listLeadSchema from '../../src/editor/forms/list-lead.form.schema.json' with { type: 'json' };
import redirectsSchema from '../../src/editor/forms/redirects.form.schema.json' with { type: 'json' };
import curtainSchema from '../../src/editor/forms/entrance-curtain.form.schema.json' with { type: 'json' };
import scrollBackdropSchema from '../../src/editor/forms/scroll-backdrop.form.schema.json' with { type: 'json' };

const PAGE = 'pages/pag-form.json';

function liveOf(files) {
  const store = createStore();
  store.load(files);
  return createLive(store);
}

function pointersOf(schema) {
  return formFields(schema)
    .map((f) => f.pointer || f.slot || f.type)
    .filter(Boolean);
}

test('#371: panels barrel still exports every form builder', () => {
  for (const builder of [
    headerFormSchema,
    menuItemFormSchema,
    sectionFormSchema,
    pageSettingsFormSchema,
    pageSlugFormSchema,
    pageStyleFormSchema,
    scrollBackdropFormSchema,
    layoutFormSchema,
    typographyFormSchema,
    colorFormSchema,
    siteSettingsFormSchema,
    redirectsFormSchema,
    customCodeFormSchema,
    templateColsFormSchema,
    templateWidgetFormSchema,
    widgetSourceFormSchema,
    listLeadFormSchema,
    sourcePropertiesFormSchema,
    newSourceFormSchema,
    widgetMotionFormSchema,
    animEditorFormSchema,
    curtainFormSchema,
    curtainStepsFormSchema,
    entranceFadeFormSchema,
    motionDefaultsFormSchema,
    entrancePageCurtainFormSchema,
    motionGroupsFormSchema,
    addMotionProp,
    motionAddOptions,
  ])
    assert.equal(typeof builder, 'function');
});

test('#371: remaining static list and match fields live in JSON schemas', () => {
  assert.deepEqual(
    redirectsSchema.fields[0].list.map((f) => [f.pointer, f.label, f.type, f.write]),
    [
      ['/from', 'From (a path on this site)', 'text', 'redirect-from'],
      ['/to', 'To', 'select', 'redirect-to'],
      ['/url', 'URL', 'text', 'redirect-from'],
      ['/status', 'Status', 'select', 'redirect-status'],
    ],
  );
  assert.deepEqual(
    (redirectsSchema.fields[0].list.find((f) => f.pointer === '/status').options || []).map(
      (o) => o[0],
    ),
    [301, 302],
  );
  const showOnly = formFields(listLeadSchema).find((f) => f.pointer === '/config/showOnly');
  assert.equal(showOnly.left.pointer, '/config/showOnly/property');
  assert.equal(showOnly.left.write, 'list-show-only-property');
  assert.equal(showOnly.right.pointer, '/config/showOnly/value');
  assert.equal(showOnly.right.write, 'list-show-only-value');
  assert.deepEqual(
    curtainSchema.fields.map((f) => f.slot || f.pointer),
    ['/total', 'timeline', '/ease'],
  );
  assert.equal(
    scrollBackdropSchema.fields.find((f) => f.pointer === '/backdrop/images').list[0].type,
    'image',
  );
});

test('#371: header, section, and page forms keep tabs, visibility, and field bindings', () => {
  const live = liveOf({
    [PAGE]: {
      id: 'pag-form',
      sections: [{ id: 'sec-form', height: 'custom', widgets: [] }],
    },
    [THEME]: { header: { rows: 4, border: 'none' } },
    [HEADER]: { rows: 3, phoneToggle: { mode: 'icon' } },
    [LANG_SITE]: { name: 'North Studio' },
  });
  const headerStyle = headerFormSchema(live, { tab: 'style' });
  assert.equal(
    headerStyle.fields.some((f) => f.pointer === '/borderColor'),
    false,
  );
  const rows = headerStyle.fields.find((f) => f.write === 'header-rows');
  assert.equal(rows.file, THEME);
  assert.equal(rows.ptr, '/header/rows');
  live.store.set(THEME, '/header/border', 'thin', { source: 'panel' });
  assert.equal(
    headerFormSchema(live, { tab: 'style' }).fields.some((f) => f.pointer === '/borderColor'),
    true,
  );
  const elements = headerFormSchema(live, { tab: 'elements' });
  assert.equal(
    formFields(elements).some((f) => f.pointer === '/phoneToggle/icon'),
    true,
  );
  const name = formFields(elements).find((f) => f.pointer === '/name');
  assert.equal(name.file, LANG_SITE);
  assert.equal(name.ptr, '/name');

  const section = sectionFormSchema(live, {
    file: PAGE,
    at: 0,
    id: 'sec-form',
    title: 'Section 1',
  });
  assert.deepEqual(
    section.tabs.map((t) => t.id),
    ['layout', 'style', 'divider'],
  );
  assert.equal(
    section.tabs[0].fields.some((f) => f.pointer === '/rows/min'),
    true,
  );
  assert.equal(section.save, PAGE + '#/sections/0');
  const layoutName = section.tabs[0].fields.find((f) => f.pointer === '/name');
  assert.equal(layoutName.file, PAGE);
  assert.equal(layoutName.ptr, '/sections/0/name');
  live.store.set(PAGE, '/sections/0/height', 'auto', { source: 'panel' });
  assert.equal(
    sectionFormSchema(live, {
      file: PAGE,
      at: 0,
      id: 'sec-form',
      title: 'Section 1',
    }).tabs[0].fields.some((f) => f.pointer === '/rows/min'),
    false,
  );

  const settings = pageSettingsFormSchema(PAGE, live);
  assert.equal(settings.save, PAGE);
  assert.ok(settings.fields.some((f) => f.pointer === '/meta/title'));
  assert.deepEqual(formSchemaProblems(settings), []);
  assert.equal(pageStyleFormSchema(PAGE).save, PAGE);
  const slug = pageSlugFormSchema(PAGE, { ownPage: true, hint: 'Own page' });
  assert.equal(slug.fields[0].ptr, '/ownPage');
  assert.equal(slug.fields[0].value, true);
});

test('#371: site, menu, source, and theme forms keep visibility, options, and bindings', () => {
  const live = liveOf({
    [SITE]: { version: 1, lang: 'en', cookieBanner: false, email: 'hi@example.com' },
    [LANG_SITE]: { version: 1, name: 'North Studio' },
    [HEADER]: { version: 1, menu: [{ id: 'mn-abou', page: 'pag-form', items: 'people' }] },
    [LANG_HEADER]: { version: 1, labels: { 'mn-abou': 'About', 'mn-abou.all': 'All' } },
    [THEME]: { version: 1, layout: { containedCols: 80 }, typography: {} },
    [ROUTES]: { version: 1, redirects: [{ from: '/old/', to: 'https://ex.com', status: 302 }] },
    'sources/people.schema.json': {
      version: 1,
      properties: [{ key: 'title', label: 'Title', type: 'text' }],
    },
  });
  const site = siteSettingsFormSchema(live);
  const cookies = site.tabs.find((t) => t.fields.some((f) => f.pointer === '/cookieBanner'));
  const bannerText = cookies.fields.find((f) => f.pointer === '/cookieBannerText');
  assert.equal(bannerText.disabled, true);
  assert.equal(bannerText.view, 'dim');
  assert.equal(
    cookies.fields.some((f) => f.pointer === '/cookieBannerSide'),
    false,
  );
  live.store.set(SITE, '/cookieBanner', true, { source: 'panel' });
  live.store.set(SITE, '/cookieBannerStyle', 'pill', { source: 'panel' });
  const cookiesOn = siteSettingsFormSchema(live).tabs.find((t) =>
    t.fields.some((f) => f.pointer === '/cookieBanner'),
  );
  assert.equal(cookiesOn.fields.find((f) => f.pointer === '/cookieBannerText').disabled, false);
  assert.equal(
    cookiesOn.fields.some((f) => f.pointer === '/cookieBannerSide'),
    true,
  );

  const entry = live.get(HEADER, '/menu/0');
  const menu = menuItemFormSchema(live, { path: [0], entry, sources: ['people'] });
  assert.equal(
    menu.fields.some((f) => f.pointer === '/all'),
    true,
  );
  assert.equal(menu.fields.find((f) => f.pointer === '/label').ptr, '/labels/mn-abou');
  assert.equal(menu.fields.find((f) => f.pointer === '/items').file, HEADER);
  const leaf = menuItemFormSchema(live, {
    path: [0],
    entry: { id: 'mn-leaf', href: '/x/' },
    sources: ['people'],
  });
  assert.equal(
    leaf.fields.some((f) => f.pointer === '/all'),
    false,
  );

  const redirects = redirectsFormSchema(live, {
    toOf: (r) => r.to,
    toOptions: () => [['https://ex.com', 'External URL']],
  });
  assert.deepEqual(formSchemaProblems(redirects), []);
  const item = redirects.fields[0].items[0];
  assert.equal(
    item.find((f) => f.pointer === '/redirects/0/from').label,
    'From (a path on this site)',
  );
  assert.equal(item.find((f) => f.pointer === '/redirects/0/url').ptr, '/redirects/0/to');
  assert.deepEqual(
    item.find((f) => f.pointer === '/redirects/0/status').options.map((o) => o[0]),
    [301, 302],
  );
  assert.equal(item.find((f) => f.pointer === '/redirects/0/status').value, 302);

  const source = widgetSourceFormSchema({
    file: PAGE,
    base: '/sections/0/widgets/0',
    mode: 'url',
    options: [['url', 'From URL']],
    main: true,
    showMain: true,
    hint: { text: 'A page per item', warn: true },
  });
  assert.equal(
    source.fields.some((f) => f.pointer === '/main'),
    true,
  );
  assert.equal(
    source.fields.some((f) => f.type === 'hint' && f.text === 'A page per item'),
    true,
  );
  const hiddenMain = widgetSourceFormSchema({
    file: PAGE,
    base: '/sections/0/widgets/0',
    mode: 'none',
    options: [['none', 'None']],
    main: false,
    showMain: false,
  });
  assert.equal(
    hiddenMain.fields.some((f) => f.pointer === '/main'),
    false,
  );

  const lead = listLeadFormSchema(
    PAGE,
    '/sections/0/widgets/0',
    'cards',
    [['cards', 'Cards']],
    live,
  );
  const showOnly = lead.fields.find((f) => f.pointer === '/config/showOnly');
  assert.equal(showOnly.left.pointer, '/config/showOnly/property');
  assert.equal(showOnly.right.disabled, true);
  assert.equal(showOnly.left.write, 'list-show-only-property');

  const props = sourcePropertiesFormSchema('people', 0, {
    key: 'title',
    label: 'Title',
    type: 'text',
  });
  assert.equal(props.fields.find((f) => f.pointer === '/type').value, 'text');
  assert.match(props.fields.find((f) => f.type === 'hint').text, /Key title/);
  assert.equal(newSourceFormSchema().save, 'new-source.json');

  const layout = layoutFormSchema(live);
  assert.equal(layout.fields.find((f) => f.pointer === '/layout/containedCols').value, 80);
  const look = {
    fontOptions: [['Inter', 'Inter']],
    rolePlaceholder: () => 'The theme has none',
    roleReset: () => ({ on: false, label: 'Use the theme’s', title: 'Use the theme’s', run() {} }),
    fontPlaceholder: () => 'The theme has none',
    fallback: () => undefined,
    typeReset: () => ({ on: false, label: 'Use the theme’s', title: 'Use the theme’s', run() {} }),
    clear() {},
  };
  const type = typographyFormSchema(live, look);
  const display = type.fields.find((f) => f.pointer === '/typography/fonts/display');
  assert.equal(display.file, THEME);
  assert.equal(display.ptr, '/typography/fonts/display');
  assert.deepEqual(display.options, [['Inter', 'Inter']]);
  assert.deepEqual(colorFormSchema().fields, [{ slot: 'colorElement' }]);
  assert.deepEqual(
    formSchemaProblems(customCodeFormSchema('headEnd', { html: '', needsConsent: false }, 'Head')),
    [],
  );
});

test('#371: backdrop, template, and motion forms keep visibility and bindings', () => {
  const live = liveOf({
    [PAGE]: {
      version: 1,
      kind: 'page',
      id: 'pag-form',
      backdrop: { images: ['a.jpg'], effect: 'fade', shade: 0.2 },
      sections: [
        {
          id: 'sec-form',
          widgets: [
            {
              id: 'wdg-list',
              type: 'list',
              source: { mode: 'all', from: 'people' },
              config: { template: 'cards' },
            },
          ],
        },
      ],
    },
    [ANIMATIONS]: {
      version: 1,
      defaults: { ease: 'power1.out' },
      animations: { 'fade-up': { type: 'reveal', duration: 0.6, ease: 'power2.out' } },
      targets: {},
      transitions: { page: { curtain: { total: 1.1, ease: 'expo.inOut' } } },
    },
  });
  const fade = scrollBackdropFormSchema(live, PAGE);
  assert.equal(
    fade.fields.some((f) => f.pointer === '/backdrop/through'),
    true,
  );
  assert.equal(
    fade.fields.some((f) => f.pointer === '/backdrop/direction'),
    false,
  );
  const image = fade.fields.find((f) => f.pointer === '/backdrop/images');
  assert.equal(image.items[0][0].label, 'Image 1');
  assert.equal(image.items[0][0].ptr, '/backdrop/images/0');
  assert.equal(image.items[0][0].type, 'image');
  live.store.set(PAGE, '/backdrop/images', [], { source: 'panel' });
  const empty = scrollBackdropFormSchema(live, PAGE);
  assert.equal(
    empty.fields.some((f) => f.pointer === '/backdrop/effect'),
    false,
  );
  assert.equal(
    empty.fields.some((f) => f.type === 'hint' && String(f.text).startsWith('Images behind')),
    true,
  );

  const cols = templateColsFormSchema('templates/card.json', 3);
  assert.equal(cols.fields[0].value, '3');
  const role = templateWidgetFormSchema('templates/card.json', '/sections/0/widgets/0', {
    role: 'title',
  });
  assert.equal(
    role.fields.some((f) => f.pointer === '/join'),
    false,
  );
  assert.equal(role.fields.find((f) => f.pointer === '/role').value, 'title');
  const joined = templateWidgetFormSchema(
    'templates/card.json',
    '/sections/0/widgets/0',
    { role: '' },
    { join: true },
  );
  assert.equal(
    joined.fields.some((f) => f.pointer === '/join'),
    true,
  );

  const motion = widgetMotionFormSchema(PAGE, '/sections/0/widgets/0/motion', 'fade-up', [
    ['fade-up', 'fade-up'],
  ]);
  assert.equal(motion.fields[0].ptr, '/sections/0/widgets/0/motion');
  assert.equal(motion.fields[0].value, 'fade-up');
  const anim = animEditorFormSchema(ANIMATIONS, '/targets/wdg', 'fade-up', [['fade-up', 'Fade']]);
  assert.equal(anim.fields[0].ptr, '/targets/wdg/animation');

  const curtain = curtainFormSchema(ANIMATIONS, CURTAIN, { total: 1.1, ease: 'expo.inOut' });
  assert.deepEqual(
    curtain.fields.map((f) => f.slot || f.pointer),
    ['/total', 'timeline', '/ease'],
  );
  assert.equal(curtain.fields[0].value, 1.1);
  assert.equal(curtain.fields[2].ptr, CURTAIN + '/ease');
  const edit = curtainEdits(live.store, ANIMATIONS, CURTAIN);
  const steps = curtainStepsFormSchema(ANIMATIONS, CURTAIN, edit, {
    individual: false,
    shared: 'expo.inOut',
  });
  assert.ok(steps.fields.some((f) => f.pointer === '/in/ease' && f.hint));

  assert.equal(entranceFadeFormSchema().id, 'entrance-fade');
  const defaults = motionDefaultsFormSchema();
  assert.equal(defaults.fields.find((f) => f.pointer === '/defaults/ease').type, 'text');
  assert.equal(
    motionDefaultsFormSchema({ gsap: {} }).fields.find((f) => f.pointer === '/defaults/ease').type,
    'ease',
  );

  const pageCurtain = entrancePageCurtainFormSchema(
    live,
    { title: 'Hello', curtainEdit: PAGE + '#/curtain' },
    { file: PAGE, ptr: '/transition' },
    { file: PAGE, ptr: '/curtain' },
  );
  assert.equal(
    pageCurtain.fields.some((f) => f.pointer === '/curtain'),
    true,
  );
  live.store.set(PAGE, '/curtain', '', { source: 'panel' });
  assert.equal(
    entrancePageCurtainFormSchema(
      live,
      { title: 'Hello', curtainEdit: PAGE + '#/curtain' },
      { file: PAGE, ptr: '/transition' },
      { file: PAGE, ptr: '/curtain' },
    ).fields.some((f) => f.pointer === '/curtain'),
    false,
  );

  const cfg = {
    animations: { 'fade-up': { type: 'reveal', duration: 0.6, ease: 'power2.out' } },
    targets: {},
  };
  const m = animationModel(cfg, 'fade-up');
  const groups = motionGroupsFormSchema(live, {
    file: ANIMATIONS,
    ptr: '/animations/fade-up',
    m,
    scope: 'animation',
  });
  assert.equal(groups.id, 'motion-groups');
  assert.ok(groups.fields.some((f) => f.type === 'collapsible'));
  assert.ok(
    pointersOf(groups).includes('/duration') ||
      formFields(groups).some((f) => f.label === 'Duration (s)'),
  );
  assert.ok(Array.isArray(motionAddOptions(m, 'from')));
});
