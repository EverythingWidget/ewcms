// A link's "newTab" (#160, src/render/hrefs.js newTabAttrs): true opens a new tab, false never;
// left out, only an external link does. A Button's link, menu items and the CTA read it; the
// check refuses it anywhere else, and the editor's LinkField keeps it when it rebuilds a link.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { loadContent } from '../src/cli/content.mjs';
import { buildRoutes } from '../src/render/routes.js';
import { newSection, newWidget, renderSections } from '../src/render/layout/index.js';
import { header, phoneMenu } from '../src/render/shell/header.js';
import { checkContent } from '../src/render/validate.js';
import { keepNewTab } from '../src/editor/lib/link-mode.js';
import * as widgetApi from '../src/widgets/widget-api.js';
import { warnings } from '../scripts/test-layout.mjs';
import { cleanup, document, load, loadModule, window } from './helpers/dom.mjs';
import { SITE_A } from './fixtures/index.mjs';

const base = loadContent(SITE_A);
const { routes } = buildRoutes(base);
const ctx = { ...base, routes, curtains: {} };
const ABOUT = 'pag-lyos';
const EXTERNAL = 'https://shop.example.com/';
const NEW_TAB = { target: '_blank', rel: 'noopener' };

const targetOf = (a) =>
  a.getAttribute('target')
    ? { target: a.getAttribute('target'), rel: a.getAttribute('rel') }
    : null;
const dom = (html) => parseHTML(`<!doctype html><html><body>${html}</body></html>`).document;

function buttonLink(link) {
  const ids = new Set();
  const w = newWidget('button', ids);
  const widget = { ...w, label: 'Book', config: { ...w.config, link } };
  const page = routes.find((r) => r.path === '/about/');
  const [html] = warnings(() =>
    renderSections({ ...ctx, route: page }, page, 'pages/pag-test.json', [
      newSection(ids, [widget]),
    ]),
  );
  return dom(html).querySelector('a.btn');
}

test('Button: newTab true opens a new tab, false never, left out only an external link', () => {
  assert.deepEqual(targetOf(buttonLink({ page: ABOUT, newTab: true })), NEW_TAB);
  assert.equal(targetOf(buttonLink({ href: EXTERNAL, newTab: false })), null);
  assert.deepEqual(targetOf(buttonLink({ href: EXTERNAL })), NEW_TAB);
  assert.equal(targetOf(buttonLink({ page: ABOUT })), null);
  assert.equal(buttonLink({ page: ABOUT, newTab: true }).getAttribute('href'), '/about/');
});

const headerWith = (nav) => {
  const c = { ...ctx, header: { version: 1, ...nav } };
  return { h: dom(header(c)), m: dom(phoneMenu(c)) };
};

test('menu items: the nav, the dropdown and the phone menu read newTab', () => {
  const { h, m } = headerWith({
    header: [
      { label: 'Me', page: ABOUT, newTab: true },
      { label: 'Shop', href: EXTERNAL, newTab: false },
      { label: 'Plain', page: ABOUT },
      {
        label: 'Work',
        page: ABOUT,
        all: 'All work',
        newTab: true,
        children: [{ label: 'Out', href: EXTERNAL, newTab: false }],
      },
    ],
  });
  const nav = (text) =>
    [...h.querySelectorAll('a')].find((a) => a.textContent.trim().startsWith(text));
  assert.deepEqual(targetOf(nav('Me')), NEW_TAB);
  assert.equal(targetOf(nav('Shop')), null);
  assert.equal(targetOf(nav('Plain')), null);
  assert.deepEqual(targetOf(nav('All work')), NEW_TAB);
  assert.equal(targetOf(nav('Out')), null);
  const big = (text) =>
    [...m.querySelectorAll('a.mmenu__big, a.mmenu__head')].find(
      (a) => a.textContent.trim() === text,
    );
  assert.deepEqual(targetOf(big('Me')), NEW_TAB);
  assert.equal(targetOf(big('Shop')), null);
  assert.deepEqual(targetOf(big('Work')), NEW_TAB);
  assert.equal(targetOf(big('Out')), null);
});

test('CTA: newTab true opens its page in a new tab, in the nav and the phone menu', () => {
  const cta = (more) =>
    headerWith({ header: [], cta: { show: true, label: 'Book', page: ABOUT, ...more } });
  const on = cta({ newTab: true });
  assert.deepEqual(targetOf(on.h.querySelector('a.nav__cta')), NEW_TAB);
  assert.deepEqual(targetOf(on.m.querySelector('a.mmenu__cta')), NEW_TAB);
  assert.equal(targetOf(cta({}).h.querySelector('a.nav__cta')), null);
  const out = headerWith({
    header: [],
    cta: { show: true, label: 'Shop', href: EXTERNAL, newTab: false },
  });
  assert.equal(targetOf(out.h.querySelector('a.nav__cta')), null);
});

test('check: newTab must be true or false', () => {
  const want = /"newTab" must be true \(always a new tab\) or false \(never\)/;
  const page = (link) =>
    checkContent('pages/pag-test.json', {
      version: 1,
      id: 'pag-test',
      kind: 'page',
      sections: [
        {
          id: 'sec-aaaa',
          widgets: [{ ...newWidget('button', new Set()), id: 'wdg-aaaa', config: { link } }],
        },
      ],
    });
  assert.deepEqual(page({ page: ABOUT, newTab: true }), []);
  assert.deepEqual(page({ href: EXTERNAL, newTab: false }), []);
  assert.match(page({ page: ABOUT, newTab: 'yes' }).join('\n'), want);
  const nav = (more) => checkContent('header.json', { version: 1, ...more });
  assert.deepEqual(nav({ header: [{ label: 'A', page: ABOUT, newTab: true }] }), []);
  assert.match(nav({ header: [{ label: 'A', page: ABOUT, newTab: 1 }] }).join('\n'), want);
  assert.deepEqual(
    nav({ header: [], cta: { show: true, label: 'B', page: ABOUT, newTab: false } }),
    [],
  );
  assert.match(
    nav({ header: [], cta: { label: 'B', page: ABOUT, newTab: 'no' } }).join('\n'),
    want,
  );
});

test("check: newTab anywhere else is refused, since that link's <a> does not read it", () => {
  const problems = checkContent('pages/pag-test.json', {
    version: 1,
    id: 'pag-test',
    kind: 'page',
    sections: [
      {
        id: 'sec-aaaa',
        widgets: [
          {
            id: 'wdg-aaaa',
            type: 'text',
            body: [{ style: 'body', text: [{ t: 'Hi', link: { page: ABOUT, newTab: true } }] }],
            config: {},
          },
        ],
      },
    ],
  });
  assert.match(
    problems.join('\n'),
    /"newTab" works only on a Button's link, a menu item and the CTA/,
  );
});

test("a site's own widget renders newTab with #widget-api's newTabAttrs", () => {
  const { newTabAttrs } = widgetApi;
  assert.equal(
    newTabAttrs({ page: ABOUT, newTab: true }, '/about/'),
    ' target="_blank" rel="noopener"',
  );
  assert.equal(newTabAttrs({ href: EXTERNAL, newTab: false }, EXTERNAL), '');
  assert.equal(newTabAttrs({ href: EXTERNAL }, EXTERNAL), widgetApi.extAttrs(EXTERNAL));
  assert.equal(newTabAttrs({ page: ABOUT }, '/about/'), '');
});

test('the editor keeps a stored newTab when it rebuilds a link', () => {
  assert.deepEqual(keepNewTab({ page: ABOUT }, { href: EXTERNAL, newTab: true }), {
    page: ABOUT,
    newTab: true,
  });
  assert.deepEqual(keepNewTab({ href: '/x/' }, { label: 'Me', page: ABOUT, newTab: false }), {
    href: '/x/',
    newTab: false,
  });
  assert.deepEqual(keepNewTab({ page: ABOUT }, { page: 'pag-boha' }), { page: ABOUT });
  assert.equal(keepNewTab(undefined, { page: ABOUT, newTab: true }), undefined);
  assert.deepEqual(keepNewTab([{ property: 'url' }], { newTab: true }), [{ property: 'url' }]);
});

// ---- LinkField, the real component: picking or typing a new link keeps the stored newTab

let mount;
let unmount;
let flushSync;
let LinkField;
let ui;

before(async () => {
  ({ Component: LinkField, mount, unmount, flushSync } = await load('fields/LinkField.svelte'));
  ({ ui } = await loadModule('state/ui.svelte.js'));
});

after(cleanup);

test('LinkField: a typed URL and a picked page keep the link’s newTab on save', () => {
  ui.pages = [{ kind: 'page', pid: ABOUT, title: 'About', path: '/about/' }];
  // the page list's popover places itself in the window
  Object.assign(globalThis, { innerWidth: 1024, innerHeight: 768 });
  const target = document.createElement('div');
  document.body.append(target);
  const calls = [];
  const live = { sources: [], get: () => [], schema: () => null };
  const app = mount(LinkField, {
    target,
    props: { live, value: { href: EXTERNAL, newTab: true }, onvalue: (v) => calls.push(v) },
  });
  flushSync();
  const input = target.querySelector('input.field__input');
  input.value = 'https://booking.example.com/';
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();
  assert.deepEqual(calls.at(-1), { href: 'https://booking.example.com/', newTab: true });
  unmount(app);

  const picked = [];
  const app2 = mount(LinkField, {
    target,
    props: { live, value: { page: 'pag-boha', newTab: false }, onvalue: (v) => picked.push(v) },
  });
  flushSync();
  target.querySelector('button.select').dispatchEvent(new window.Event('click', { bubbles: true }));
  flushSync();
  const option = [...document.querySelectorAll('[role="option"]')].find((o) =>
    o.textContent.includes('About'),
  );
  assert.ok(option, 'the page list offers About');
  option.dispatchEvent(new window.Event('click', { bubbles: true }));
  flushSync();
  assert.deepEqual(picked.at(-1), { page: ABOUT, newTab: false });
  unmount(app2);
});
