// Header › Menu: the menu as a tree of Pages rows (PageRow). The real HeaderPart mounted
// (linkedom): dropdown links nest under their item, a double click opens that link's settings,
// and Set as home page asks for the pages op that points "/" at its page.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanup, document, load, loadModule, window } from './helpers/dom.mjs';
import { resolveForm } from '../src/editor/forms/resolve.js';

let HeaderPart;
let mount;
let unmount;
let flushSync;
let ui;

before(async () => {
  ({ Component: HeaderPart, mount, unmount, flushSync } = await load('HeaderPart.svelte'));
  ({ ui } = await loadModule('ui.svelte.js'));
  globalThis.CSS ??= { escape: (s) => String(s).replace(/["\\]/g, '\\$&') };
  globalThis.ResizeObserver ??= class {
    observe() {}
    disconnect() {}
  };
  globalThis.innerWidth ??= 1280;
  globalThis.innerHeight ??= 800;
});

after(cleanup);

// the shared header.json's structure; its labels are the language's (lang/header.json, by id)
const MENU = [
  { id: 'mn-home', page: 'pag-home' },
  {
    id: 'mn-phot',
    page: 'pag-phot',
    children: [
      { id: 'mn-peop', page: 'pag-peop' },
      { id: 'mn-plac', page: 'pag-plac' },
    ],
  },
  { id: 'mn-abou', page: 'pag-abou' },
  { id: 'mn-inst', href: 'https://instagram.com/eeliya' },
];
const LABELS = {
  'mn-home': 'Home',
  'mn-phot': 'Photography',
  'mn-peop': 'People',
  'mn-plac': 'Places',
  'mn-abou': 'About',
  'mn-inst': 'Instagram',
};
const ROUTES = [
  { path: '/', id: 'home', pid: 'pag-home' },
  { path: '/photography/', id: 'photography', pid: 'pag-phot' },
  { path: '/photography/people/', id: 'photography/people', pid: 'pag-peop' },
  { path: '/photography/places/', id: 'photography/places', pid: 'pag-plac' },
  { path: '/about/', id: 'about', pid: 'pag-abou' },
];

function setup() {
  ui.pages = ROUTES.map((r) => ({ kind: 'page', pid: r.pid, title: r.id, path: r.path }));
  const target = document.createElement('div');
  document.body.append(target);
  const sets = [];
  const ops = [];
  const live = {
    sources: [],
    routes: ROUTES,
    get: (file, ptr) =>
      ptr === '/header'
        ? MENU
        : file === 'lang/header.json' && ptr.startsWith('/labels/')
          ? LABELS[ptr.slice('/labels/'.length)]
          : undefined,
    changed: () => false,
    schema: () => null,
    store: {
      set: (file, ptr, value) => sets.push({ file, ptr, value }),
      remove: (file, ptr) => sets.push({ file, ptr, value: undefined }),
      batch: (fn) => fn(),
      lastStep: () => null,
    },
  };
  const actions = { pagesOp: async (body) => (ops.push(body), { oldHome: 'old-home' }) };
  const app = mount(HeaderPart, { target, props: { live, actions, tab: 'menu' } });
  flushSync();
  const fire = (el, type, detail = 1) => {
    const ev = new window.Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'detail', { value: detail });
    el.dispatchEvent(ev);
    flushSync();
  };
  const rowOf = (label) =>
    [...target.querySelectorAll('.page-row')].find(
      (r) => r.querySelector('.page-row__title > span').textContent === label,
    );
  return { target, sets, ops, app, fire, rowOf };
}

const titles = (el) =>
  [...el.querySelectorAll(':scope > li > .page-row .page-row__title > span')].map((s) => s.textContent);

test('the tree: top links in order, dropdown links nested under their item', () => {
  const f = setup();
  const top = f.target.querySelector('.header-part__tree > .header-part__list');
  assert.deepEqual(titles(top), ['Home', 'Photography', 'About', 'Instagram']);
  const kids = top.querySelectorAll(':scope > li')[1].querySelector('.header-part__kids');
  assert.deepEqual(titles(kids), ['People', 'Places']);
  assert.equal(top.querySelectorAll('.header-part__kids').length, 1);
  assert.equal(f.rowOf('People').querySelector('.page-row__path').textContent, '/photography/people/');
  assert.equal(
    f.rowOf('Instagram').querySelector('.page-row__path').textContent,
    'https://instagram.com/eeliya',
  );
  assert.ok(f.rowOf('Home').querySelector('.page-row__home'), 'the "/" row has the house');
  assert.equal(f.target.querySelectorAll('.page-row__home').length, 1);
  assert.ok(f.rowOf('Photography').querySelector('[aria-label="Add a link inside Photography"]'));
  assert.equal(f.rowOf('People').querySelector('[aria-label^="Add a link inside"]'), null);
  unmount(f.app);
});

test("double-clicking a row opens that link's settings, in the page tone", () => {
  const f = setup();
  assert.equal(document.querySelector('.settings-popup'), null);
  f.fire(f.rowOf('People').querySelector('.page-row__open'), 'dblclick');
  const pop = document.querySelector('.settings-popup');
  assert.ok(pop, 'a settings pop-up');
  assert.ok(pop.classList.contains('settings-popup--page'));
  assert.equal(pop.querySelector('.settings-popup__name').textContent, 'People');
  assert.equal(pop.querySelector('input').value, 'People');
  assert.ok(f.rowOf('People').classList.contains('is-selected'));
  unmount(f.app);
});

test('Set as home page: the "home" pages op for its page; not offered on the home link', async () => {
  const f = setup();
  f.fire(f.rowOf('Home').querySelector('.page-row__open'), 'dblclick');
  assert.equal(document.querySelector('.settings-popup .header-part__sethome'), null);
  f.fire(f.rowOf('About').querySelector('.page-row__open'), 'dblclick');
  const btn = document.querySelector('.settings-popup .header-part__sethome button');
  assert.equal(btn.disabled, false);
  f.fire(btn, 'click');
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(f.ops, [{ op: 'home', id: 'pag-abou' }]);
  // pages whose slugs start with its own keep theirs: nothing to move out first
  f.fire(f.rowOf('Photography').querySelector('.page-row__open'), 'dblclick');
  assert.equal(document.querySelector('.settings-popup .header-part__sethome button').disabled, false);
  unmount(f.app);
});

test("a dropdown's 'all' link field says where the link is: at the top", () => {
  const f = setup();
  f.fire(f.rowOf('Photography').querySelector('.page-row__open'), 'dblclick');
  const labels = [...document.querySelectorAll('.settings-popup .field__label')].map((l) => l.textContent);
  const all = labels.find((t) => /dropdown/.test(t) && /Link to the page/.test(t));
  assert.ok(all, labels.join(' | '));
  assert.match(all, /top of the dropdown/);
  assert.doesNotMatch(all, /end of the dropdown/);
  unmount(f.app);
});

test('+ on a top row adds a link inside it and opens it; remove takes the link out', () => {
  const f = setup();
  f.fire(f.rowOf('About').querySelector('[aria-label="Add a link inside About"]'), 'click');
  const added = f.sets.findLast((s) => s.file === 'header.json');
  assert.equal(added.ptr, '/header');
  assert.equal(added.value[2].children.length, 1);
  // the new item's id, its label in the language's header.json
  const { id } = added.value[2].children[0];
  assert.match(id, /^mn-[a-z0-9]{4}$/);
  assert.deepEqual(f.sets.at(-1), { file: 'lang/header.json', ptr: `/labels/${id}`, value: 'New link' });
  f.sets.length = 0;
  f.fire(f.rowOf('Places').querySelector('[aria-label="Remove Places from menu"]'), 'click');
  assert.deepEqual(f.sets[0], { file: 'lang/header.json', ptr: '/labels/mn-plac', value: undefined });
  assert.deepEqual(
    f.sets.at(-1).value[1].children.map((c) => c.id),
    ['mn-peop'],
  );
  unmount(f.app);
});

// #175 Part 3: the Menu item popup is a form: its id is the URL's form, and a form link opens it
const esc = (el) => {
  const e = new window.Event('keydown', { bubbles: true, cancelable: true });
  e.key = 'Escape';
  el.dispatchEvent(e);
};

test('a menu item popup is the open form (form=mn-…), with no Locate; Esc closes it and the form', () => {
  const f = setup();
  f.fire(f.rowOf('People').querySelector('.page-row__open'), 'dblclick');
  assert.equal(ui.form, 'mn-peop');
  const pop = document.querySelector('.settings-popup');
  assert.equal(pop.querySelector('[aria-label="Show it in the preview"]'), null);
  esc(pop);
  flushSync();
  assert.equal(document.querySelector('.settings-popup'), null);
  assert.equal(ui.menuItem, null);
  assert.equal(ui.form, '');
  unmount(f.app);
});

test("a form=mn-… link opens Header › Menu and that link's popup, a dropdown link too", async () => {
  const { openPopupForm } = await loadModule('at.js');
  ui.panel = 'areas';
  const form = resolveForm('mn-plac', { content: { 'header.json': { version: 1, header: MENU } } });
  assert.equal(openPopupForm(form), true);
  assert.equal(ui.panel, 'header');
  assert.equal(ui.sections.headertab, 'menu');
  const f = setup();
  const pop = document.querySelector('.settings-popup');
  assert.equal(pop.querySelector('.settings-popup__name').textContent, 'Places');
  assert.ok(f.rowOf('Places').classList.contains('is-selected'));
  assert.equal(ui.form, 'mn-plac');
  unmount(f.app);
  assert.equal(ui.menuItem, null, 'leaving the Header closes it');
});

test('an old menu item with no id opens its popup but stays out of the URL', () => {
  MENU.push({ href: '/old/' });
  try {
    ui.form = '';
    const f = setup();
    f.fire(f.rowOf('(no label)').querySelector('.page-row__open'), 'dblclick');
    assert.ok(document.querySelector('.settings-popup'), 'its popup');
    assert.equal(ui.form, '');
    unmount(f.app);
  } finally {
    MENU.pop();
  }
});
