import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule, window } from '../helpers/dom.mjs';

let Breadcrumb;
let mount;
let unmount;
let flushSync;
let ui;
let selectSection;
let openSectionPopup;
let closeSectionPopup;
let showWidget;
let closeWidgetPopup;
let deselect;

function fakeWindow() {
  window.Element.prototype.scrollIntoView ??= () => {};
  Object.assign(globalThis, {
    innerWidth: 1024,
    innerHeight: 768,
    addEventListener: () => {},
    removeEventListener: () => {},
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
  });
}

before(async () => {
  fakeWindow();
  ({ Component: Breadcrumb, mount, unmount, flushSync } = await load('Breadcrumb.svelte'));
  ({
    ui,
    selectSection,
    openSectionPopup,
    closeSectionPopup,
    showWidget,
    closeWidgetPopup,
    deselect,
  } = await loadModule('ui.svelte.js'));
});

after(cleanup);

function makeLive(extra = {}) {
  const files = {
    'site.json': { version: 1, lang: 'en', url: 'https://example.com' },
    'routes.json': {
      version: 1,
      pages: {
        home: 'pg-home',
        about: 'pg-about',
      },
    },
    'pages/pg-home.json': { version: 1, title: 'Home', sections: [] },
    'pages/pg-about.json': {
      version: 1,
      title: 'About',
      sections: [
        {
          id: 'sec-1',
          widgets: [
            { id: 'wdg-text', type: 'text' },
            { id: 'wdg-named', type: 'text', name: 'Page intro' },
          ],
        },
        {
          id: 'sec-2',
          synced: 'sy-cta',
        },
      ],
    },
    'synced/sy-cta.json': {
      version: 1,
      name: 'Newsletter CTA',
      sections: [{ id: 'sec-sy', widgets: [{ id: 'wdg-sy', type: 'button' }] }],
    },
    'templates/tpl-post.json': {
      version: 1,
      name: 'Blog post',
      sections: [{ id: 'sec-tpl', widgets: [{ id: 'wdg-tpl', type: 'image' }] }],
    },
    'header.json': { version: 1, labels: {} },
    'footer.json': {
      version: 1,
      sections: [{ id: 'sec-ft', widgets: [{ id: 'wdg-ft', type: 'text' }] }],
    },
    ...extra,
  };
  return {
    files,
    get(file, ptr) {
      const root = files[file];
      if (!ptr || ptr === '/') return root;
      return ptr
        .replace(/^\//, '')
        .split('/')
        .reduce((acc, k) => acc?.[k], root);
    },
  };
}

function resetUi(overrides = {}) {
  deselect();
  Object.assign(ui, {
    mode: 'browse',
    panel: 'areas',
    viewport: 'desktop',
    dialogs: [],
    form: '',
    themeElement: '',
    popup: false,
    section: null,
    selSection: null,
    widget: null,
    target: { kind: 'page', pid: 'pg-home', path: '/', title: 'Home' },
    ...overrides,
  });
}

function pathText(root) {
  return root
    .querySelector('nav[aria-label="Where you are"]')
    .textContent.replace(/\s+/g, ' ')
    .trim();
}

function mountBar(live = makeLive(), actions = { setPanel() {} }) {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Breadcrumb, { target, props: { live, actions } });
  flushSync();
  return {
    target,
    text: () => pathText(target),
    nav: () => target.querySelector('nav[aria-label="Where you are"]'),
    langButton: () => target.querySelector('[aria-label="Language"]'),
    clean: () => {
      unmount(app);
      target.remove();
    },
  };
}

test('renders Areas at root and Areas -> Media for top-level dialogs', () => {
  resetUi();
  const bar = mountBar();
  assert.equal(bar.text(), 'Areas');

  ui.dialogs = ['media'];
  flushSync();
  assert.equal(bar.text(), 'Areas → Media');

  ui.dialogs = ['siteSettings'];
  flushSync();
  assert.equal(bar.text(), 'Areas → Site settings');

  ui.dialogs = ['sources'];
  flushSync();
  assert.equal(bar.text(), 'Areas → Sources');

  bar.clean();
});

test('renders page, section, widget, widget popup, section popup, and page settings paths', () => {
  resetUi({
    mode: 'edit',
    panel: 'pages',
    target: { kind: 'page', pid: 'pg-about', path: '/about/', title: 'About' },
  });
  const bar = mountBar();
  assert.equal(bar.text(), 'Areas → Pages → About');

  showWidget('wdg-text', false);
  flushSync();
  assert.equal(bar.text(), 'Areas → Pages → About → Section 1 → Text');

  showWidget('wdg-text', true);
  ui.form = 'wdg-text/content';
  flushSync();
  assert.equal(bar.text(), 'Areas → Pages → About → Section 1 → Text → Widget popup → Content');

  closeWidgetPopup();
  flushSync();
  assert.equal(bar.text(), 'Areas → Pages → About → Section 1 → Text');

  showWidget('wdg-named', false);
  flushSync();
  assert.equal(bar.text(), 'Areas → Pages → About → Section 1 → Page intro');

  openSectionPopup('sec-1');
  ui.form = 'sec-1/layout';
  flushSync();
  assert.equal(bar.text(), 'Areas → Pages → About → Section 1 → Layout');

  closeSectionPopup();
  flushSync();
  assert.equal(bar.text(), 'Areas → Pages → About → Section 1');

  selectSection('sec-2');
  flushSync();
  assert.equal(bar.text(), 'Areas → Pages → About → Newsletter CTA');

  ui.dialogs = ['pageSettings'];
  flushSync();
  assert.equal(bar.text(), 'Areas → Pages → About → Page settings');

  bar.clean();
});

test('renders Header, Footer, Templates, Synced sections, and Theme sub-areas', () => {
  resetUi({
    mode: 'edit',
    panel: 'footer',
    target: { kind: 'part', id: 'footer', title: 'Footer' },
  });
  const bar = mountBar();
  assert.equal(bar.text(), 'Areas → Footer');

  showWidget('wdg-ft', false);
  flushSync();
  assert.equal(bar.text(), 'Areas → Footer → Section 1 → Text');

  deselect();
  ui.panel = 'header';
  ui.target = { kind: 'part', id: 'header', title: 'Header' };
  flushSync();
  assert.equal(bar.text(), 'Areas → Header');

  ui.panel = 'templates';
  ui.target = { kind: 'item-template', id: 'tpl-post', title: 'Blog post' };
  flushSync();
  assert.equal(bar.text(), 'Areas → Templates → Blog post');

  showWidget('wdg-tpl', false);
  flushSync();
  assert.equal(bar.text(), 'Areas → Templates → Blog post → Section 1 → Image');

  deselect();
  ui.panel = 'pages';
  ui.target = { kind: 'synced', id: 'sy-cta', title: 'Newsletter CTA' };
  flushSync();
  assert.equal(bar.text(), 'Areas → Synced sections → Newsletter CTA');

  ui.mode = 'browse';
  ui.panel = 'theme';
  ui.themeElement = 'color';
  ui.target = { kind: 'page', pid: 'pg-home', path: '/', title: 'Home' };
  flushSync();
  assert.equal(bar.text(), 'Areas → Color');

  bar.clean();
});

test('browse mode crumbs navigate to Areas, area panel, or close dialog on top', () => {
  const panels = [];
  const actions = {
    setPanel(p) {
      panels.push(p);
      ui.panel = p;
    },
  };
  resetUi({
    mode: 'browse',
    panel: 'pages',
    dialogs: ['pageSettings'],
    target: { kind: 'page', pid: 'pg-about', path: '/about/', title: 'About' },
  });
  const bar = mountBar(makeLive(), actions);
  assert.equal(bar.text(), 'Areas → Pages → About → Page settings');

  const buttons = () => [...bar.nav().querySelectorAll('button')];
  assert.deepEqual(
    buttons().map((b) => b.textContent.trim()),
    ['Areas', 'Pages', 'About'],
  );

  buttons()[2].click();
  flushSync();
  assert.deepEqual(ui.dialogs, []);
  assert.equal(bar.text(), 'Areas → Pages → About');
  assert.deepEqual(panels, []);

  buttons()[1].click();
  flushSync();
  assert.deepEqual(panels, ['pages']);

  buttons()[0].click();
  flushSync();
  assert.deepEqual(panels, ['pages', 'areas']);

  bar.clean();
});

test('in edit mode the breadcrumb is disabled while the language selector stays enabled', async () => {
  resetUi({
    mode: 'edit',
    panel: 'pages',
    target: { kind: 'page', pid: 'pg-about', path: '/about/', title: 'About' },
  });
  const live = makeLive({
    'site.json': { version: 1, lang: 'en', languages: ['en', 'nl', 'de'], url: 'https://example.com' },
  });
  const switched = [];
  ui.lang = 'en';
  const bar = mountBar(live, {
    setPanel() {},
    switchLanguage(code) {
      switched.push(code);
      ui.lang = code;
    },
  });
  assert.equal(bar.nav().hasAttribute('data-disabled'), true);
  assert.equal(bar.nav().querySelectorAll('button').length, 0);

  const langBtn = bar.langButton();
  assert.ok(langBtn);
  assert.equal(langBtn.disabled, false);
  assert.equal(langBtn.textContent.trim(), 'EN');

  langBtn.click();
  flushSync();
  await new Promise((r) => setTimeout(r, 0));
  flushSync();
  const listItems = [...document.querySelectorAll('[role="option"]')];
  assert.deepEqual(
    listItems.map((r) => r.textContent.trim()),
    ['EN', 'NL', 'DE'],
  );

  listItems[1].click();
  flushSync();
  assert.deepEqual(switched, ['nl']);
  assert.equal(langBtn.textContent.trim(), 'NL');

  bar.clean();
});
