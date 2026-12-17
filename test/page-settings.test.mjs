// Page settings and template settings are one dialog, opened by a gear on a Pages / Templates row
// and by the gear at the end of the page's header. The real PagesList, PageHead, SectionToolbar
// and PageSettingsDialog mounted (linkedom).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { routed } from './helpers/routed.mjs';
import { cleanup, document, load, loadModule, window } from './helpers/dom.mjs';

let PagesList;
let PageSettingsDialog;
let PageHead;
let SectionToolbar;
let mount;
let unmount;
let flushSync;
let ui;
let dialogs;

before(async () => {
  ({ Component: PagesList, mount, unmount, flushSync } = await load('PagesList.svelte'));
  ({ Component: PageSettingsDialog } = await load('PageSettingsDialog.svelte'));
  ({ Component: PageHead } = await load('PageHead.svelte'));
  ({ Component: SectionToolbar } = await load('SectionToolbar.svelte'));
  ({ ui } = await loadModule('ui.svelte.js'));
  dialogs = await loadModule('dialogs.svelte.js');
  globalThis.CSS ??= { escape: (s) => String(s).replace(/["\\]/g, '\\$&') };
  globalThis.ResizeObserver ??= class {
    observe() {}
    disconnect() {}
  };
});

after(cleanup);

const text = (t) => ({ id: 'wdg-aaaa', type: 'text', body: [{ style: 'title', text: [{ t }] }] });
const page = (id, title) => ({
  version: 1,
  kind: 'page',
  id,
  sections: [{ id: 'sec-aaaa', widgets: [text(title)] }],
});
const SITE = {
  version: 1,
  name: 'Mock',
  title: 'Mock Studio',
  description: 'The site blurb',
  socialImage: 'site/og.jpg',
  url: 'https://x.test',
};
const files = routed({
  home: page('pag-home', 'Home'),
  about: page('pag-abou', 'About'),
  'site.json': SITE,
});
files['templates/tpl-card.json'] = {
  version: 1,
  kind: 'item-template',
  id: 'tpl-card',
  name: 'Card',
  sections: [{ id: 'sec-tpl', widgets: [] }],
};
const routes = [
  { path: '/', id: 'home', pid: 'pag-home', title: 'Home' },
  { path: '/about/', id: 'about', pid: 'pag-abou', title: 'About' },
];
const liveOf = (f) => ({
  files: f,
  routes,
  routeOf: () => routes[1],
  sources: [],
  get: (file, ptr) =>
    ptr
      .split('/')
      .filter(Boolean)
      .reduce((o, k) => o?.[k], f[file]),
  changed: () => false,
  current: (file) => f[file],
  store: { set() {} },
});
const live = liveOf(files);
const actions = { setPanel() {}, pickTarget() {}, pagesOp: async () => null };

const mountIn = (Component, props) => {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(Component, { target, props });
  flushSync();
  return { target, app };
};
const dialogOf = (file, title, l = live) => {
  dialogs.openPageSettings({ file, title });
  return mountIn(PageSettingsDialog, { live: l, actions: {} });
};

test('a page row has a gear that opens that page’s settings; buttons are packed right, gear last', () => {
  ui.pages = routes.map((r) => ({ kind: 'page', pid: r.pid, title: r.title, path: r.path }));
  const { target, app } = mountIn(PagesList, { live, actions });
  const row = target.querySelector('.page-row:has([aria-label="Settings of About"])');
  assert.ok(row, 'About has a settings gear');
  assert.equal(
    row.querySelectorAll('.page-row__slot').length,
    0,
    'no empty slots holding the place',
  );
  const buttons = [...row.querySelectorAll('button')].map((b) => b.getAttribute('aria-label'));
  assert.equal(buttons.at(-1), 'Settings of About');
  row.querySelector('[aria-label="Settings of About"]').click();
  assert.ok(dialogs.isOpen('pageSettings'));
  assert.deepEqual(dialogs.argsOf('pageSettings'), { file: 'pages/pag-abou.json', title: 'About' });
  dialogs.closeDialog('pageSettings');
  unmount(app);
});

test('a template row has a gear that opens that template’s settings', () => {
  ui.pages = [
    { kind: 'item-template', id: 'tpl-card', title: 'Card', path: '/__template/tpl-card/' },
  ];
  const { target, app } = mountIn(PagesList, { live, actions, area: 'templates' });
  const gear = target.querySelector('[data-templates] [aria-label="Settings of Card"]');
  assert.ok(gear);
  assert.equal(gear.getAttribute('title'), 'Template settings');
  gear.click();
  assert.deepEqual(dialogs.argsOf('pageSettings'), {
    file: 'templates/tpl-card.json',
    title: 'Card',
  });
  dialogs.closeDialog('pageSettings');
  unmount(app);
});

test('the page’s header ends with a gear that opens the page settings', () => {
  ui.pages = [{ kind: 'page', pid: 'pag-abou', title: 'About', path: '/about/' }];
  ui.target = { ...ui.pages[0] };
  const { target, app } = mountIn(PageHead, { live, actions: {} });
  const gear = target.querySelector('[aria-label="Page settings"]');
  assert.ok(gear, 'a gear in the header');
  gear.click();
  assert.deepEqual(dialogs.argsOf('pageSettings'), { file: 'pages/pag-abou.json', title: 'About' });
  dialogs.closeDialog('pageSettings');
  unmount(app);
});

test('a template’s header has the same gear, which opens the template settings', () => {
  ui.pages = [
    { kind: 'item-template', id: 'tpl-card', title: 'Card', path: '/__template/tpl-card/' },
  ];
  ui.target = { ...ui.pages[0] };
  const { target, app } = mountIn(PageHead, { live, actions: {} });
  const gear = target.querySelector('[aria-label="Template settings"]');
  assert.ok(gear);
  gear.click();
  assert.equal(dialogs.argsOf('pageSettings').file, 'templates/tpl-card.json');
  dialogs.closeDialog('pageSettings');
  unmount(app);
});

test('the template toolbar: the card’s name and + to add a widget, no gear', () => {
  const adds = [];
  const { target, app } = mountIn(SectionToolbar, {
    live,
    file: 'templates/tpl-card.json',
    addOnly: true,
    cardName: 'Card',
    onadd: () => adds.push(1),
  });
  assert.match(target.textContent, /Card/);
  const buttons = [...target.querySelectorAll('button')];
  assert.deepEqual(
    buttons.map((b) => b.getAttribute('aria-label')),
    ['Add widget'],
  );
  buttons[0].click();
  assert.equal(adds.length, 1);
  unmount(app);
});

test('page settings: Slug first, then SEO (Title, Description, Social image, the previews), then Advanced', () => {
  const { target, app } = dialogOf('pages/pag-abou.json', 'About');
  const dialog = target.querySelector('dialog');
  assert.match(dialog.textContent, /Page settings · About/);
  const order = [
    'Slug',
    'SEO',
    'Title',
    'Description',
    'Social image',
    'Search result',
    'Social card',
    'Advanced',
    'Hide from search',
    'Canonical URL',
  ];
  const at = order.map((w) => dialog.textContent.indexOf(w));
  assert.ok(
    at.every((i) => i >= 0),
    `every part shows: ${order.filter((w, i) => at[i] < 0)}`,
  );
  assert.deepEqual(
    [...at].sort((a, b) => a - b),
    at,
    'in that order',
  );
  assert.ok(!/Share image|Share card/.test(dialog.textContent), 'Social image, Social card');
  assert.ok(!/Its URL:/.test(dialog.textContent), 'no note repeating the URL under the slug');
  dialogs.closeDialog('pageSettings');
  unmount(app);
});

test('page settings: an empty Title, Description and Social image show what they fall back to', () => {
  const { target, app } = dialogOf('pages/pag-abou.json', 'About');
  const placeholders = [...target.querySelectorAll('input, textarea')].map(
    (i) => i.getAttribute('placeholder') || '',
  );
  assert.ok(placeholders.includes('Using the page’s heading: “About”'), placeholders.join(' | '));
  assert.ok(placeholders.includes('Using the site’s description (Site settings › SEO)'));
  assert.match(target.textContent, /Using the site’s image \(Site settings › SEO\)/);
  assert.ok(
    target.querySelector('.field__image-fallback'),
    'the site image shows dimmed in the thumb',
  );
  dialogs.closeDialog('pageSettings');
  unmount(app);
});

test('page settings: a field that is set shows its own value, not the fallback', () => {
  const own = {
    ...files,
    'pages/pag-abou.json': {
      ...files['pages/pag-abou.json'],
      meta: { title: 'About us', socialImage: 'about/own.jpg' },
    },
  };
  const { target, app } = dialogOf('pages/pag-abou.json', 'About', liveOf(own));
  assert.ok([...target.querySelectorAll('input')].some((i) => i.value === 'About us'));
  assert.ok(!target.querySelector('.field__image-fallback'));
  assert.ok(!/Using the site’s image/.test(target.textContent));
  dialogs.closeDialog('pageSettings');
  unmount(app);
});

test('template settings: Name and Whole item clickable, nothing of SEO', () => {
  const { target, app } = dialogOf('templates/tpl-card.json', 'Card');
  const dialog = target.querySelector('dialog');
  assert.match(dialog.textContent, /Template settings · Card/);
  assert.match(dialog.textContent, /Name/);
  assert.match(dialog.textContent, /Whole item clickable/);
  assert.ok(!/SEO|Slug|Social image/.test(dialog.textContent));
  dialogs.closeDialog('pageSettings');
  unmount(app);
});

test('page settings: the slug field holds the default language’s own slug; the note goes from it', () => {
  const own = liveOf({
    ...files,
    'lang/routes.json': { version: 1, slugs: { 'pag-abou': 'over-ons' } },
  });
  const { target, app } = dialogOf('pages/pag-abou.json', 'About', own);
  const input = target.querySelector('dialog input');
  assert.equal(input.value, 'over-ons');
  input.value = 'wie-wij-zijn';
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();
  assert.match(
    target.textContent,
    /\/over-ons\/ → \/wie-wij-zijn\/: links follow, a redirect is added\./,
  );
  unmount(app);
});

test('template settings: the Name from its schema and Whole item clickable save the same JSON as before', () => {
  const sets = [];
  const l = { ...live, store: { set: (...a) => sets.push(a) } };
  const { target, app } = dialogOf('templates/tpl-card.json', 'Card', l);
  const name = target.querySelector('dialog input:not([type="checkbox"])');
  assert.equal(name.value, 'Card', 'Name holds the template’s name');
  name.value = 'Tile';
  name.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();
  assert.deepEqual(sets.at(-1).slice(0, 3), ['templates/tpl-card.json', '/name', 'Tile']);
  const clickable = target.querySelector('dialog input[role="switch"]');
  clickable.checked = false;
  clickable.dispatchEvent(new window.Event('change', { bubbles: true }));
  flushSync();
  assert.deepEqual(sets.at(-1), [
    'templates/tpl-card.json',
    '/clickable',
    false,
    { source: 'panel' },
  ]);
  dialogs.closeDialog('pageSettings');
  unmount(app);
});

test('page settings and template settings open from their form link, and Esc closes them', async () => {
  const at = await loadModule('at.js');
  // linkedom has no modal dialogs: open and close as a browser does
  const proto = Object.getPrototypeOf(document.createElement('dialog'));
  Object.defineProperty(proto, 'open', {
    configurable: true,
    get() {
      return this.hasAttribute('open');
    },
  });
  proto.showModal = function () {
    this.setAttribute('open', '');
  };
  proto.close = function () {
    if (!this.hasAttribute('open')) return;
    this.removeAttribute('open');
    this.dispatchEvent(new window.Event('close'));
  };
  const { app } = mountIn(PageSettingsDialog, { live, actions: {} });
  for (const [id, title] of [
    ['pag-abou', /Page settings/],
    ['tpl-card', /Template settings · Card/],
  ]) {
    const file = id.startsWith('tpl-') ? 'templates/' + id + '.json' : 'pages/' + id + '.json';
    assert.ok(
      at.openDialogForm(
        {
          surface: 'dialog',
          target: { kind: id.startsWith('tpl-') ? 'template' : 'page-settings', id, file },
        },
        live,
      ),
      id + ' opens',
    );
    dialogs.syncDialogs();
    flushSync();
    const d = document.body.querySelector('dialog[open]');
    assert.ok(d, id + ': the dialog is open');
    assert.match(d.textContent, title);
    const e = new window.Event('cancel', { cancelable: true });
    d.dispatchEvent(e);
    if (!e.defaultPrevented) d.close();
    flushSync();
    assert.equal(dialogs.isOpen('pageSettings'), false, id + ': Esc closes it');
  }
  unmount(app);
});
