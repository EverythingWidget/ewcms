import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';
import { editorRender } from '../helpers/editor-render.mjs';
import { readContentFiles } from '../../src/editor/server/local-data-layer.mjs';
import { contentFromFiles, HEADER, LANG_HEADER, LANG_SITE, SITE } from '../../src/render/content/files.js';
import { getRoutes } from '../../src/render/content/routes.js';
import { hrefOf } from '../../src/render/hrefs.js';
import {
  ALWAYS_RENDER_ON_CHANGE,
  BUILTIN_WIDGETS,
  TEMPLATE_WIDGETS,
  WIDGET_TYPES,
  registerWidgets,
  renderKeyOf,
  widgetProblems,
  widgetType,
} from '../../src/widgets/index.js';
import { checkContent } from '../../src/render/check/validate.js';
import { renderSections } from '../../src/render/layout/index.js';
import { loadContent } from '../../src/cli/content.mjs';
import { buildRoutes } from '../../src/render/content/routes.js';
import { warnings, lay } from '../helpers/test-layout.mjs';
import { sectionRenderKey } from '../../src/render/layout/background.js';
import { markRendered, patchTexts, syncLayout } from '../../src/editor/overlay/layout-sync.js';
import { applySiteName } from '../../src/editor/preview/shell-sync.js';
import { headerKey, needsReload, siteKey } from '../../src/editor/lib/needs-reload.js';
import { createStore } from '../../src/editor/store.js';
import { SITE_A } from '../fixtures/index.mjs';

globalThis.CSS ??= { escape: (s) => String(s) };
const read = (f) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const F = 'pages/pag-boha.json';
const files = readContentFiles(SITE_A);
const base = JSON.parse(read('test/fixtures/site-a/content/en/pages/pag-boha.json'));
const content = contentFromFiles(files);
const aboutId = Object.values(content.pages).find((p) => p.id && p.id !== base.id)?.id;

const href = (link) => hrefOf({ ...content, routes: getRoutes(content, { unbuilt: true }) }, link);

const two = () => [
  {
    id: 'sec-aaaa',
    widgets: [
      { id: 'wdg-bttn', type: 'button', label: 'Go', config: { link: { href: '/about/' } } },
      { id: 'wdg-hero', type: 'hero', title: 'Noor', eyebrow: 'Hi', body: '' },
      { id: 'wdg-capt', type: 'image', src: '', caption: 'Hello' },
    ],
  },
  {
    id: 'sec-bbbb',
    widgets: [
      { id: 'wdg-bt02', type: 'button', label: 'Two', config: { link: { href: '/b/' } } },
      { id: 'wdg-bt03', type: 'button', label: 'Three' },
    ],
  },
];
const page = (sections = two()) => ({ ...base, sections });

function rendered(data, id) {
  const r = editorRender(SITE_A, { path: '/', file: F, data, ids: [id] });
  assert.equal(r.error, undefined, r.error);
  return r.html[id];
}

function preview(sections = two()) {
  const data = page(sections);
  const html = sections.map((s) => rendered(data, s.id)).join('');
  const { document } = parseHTML(`<main data-router-view data-page-file="${F}">${html}</main>`);
  const view = document.querySelector('main');
  const store = createStore();
  store.load({ [F]: data });
  markRendered(document, store, view);
  let edits = null;
  store.on((e) => (edits = e.edits));
  const write = (el, v) => (el.textContent = String(v));
  const set = (ptr, v) => {
    store.set(F, ptr, v, { source: 'panel', key: `k:${ptr}` });
    return patchTexts(view, store, edits, write, { href });
  };
  const sync = () => [...syncLayout(document, store, { structure: true, root: view, href })];
  return { document, view, store, set, sync, write };
}
const norm = (el) => {
  const walk = (node) => {
    if (node.nodeType === 3) return node.textContent.replace(/\s+/g, ' ');
    if (node.nodeType !== 1) return '';
    const attrs = [...node.attributes]
      .map((a) => `${a.name}="${a.value.replace(/(--[\w-]+): /g, '$1:').trim()}"`)
      .sort()
      .join(' ');
    return `<${node.localName} ${attrs}>${[...node.childNodes].map(walk).join('')}</${node.localName}>`;
  };
  return walk(el).replace(/> </g, '><');
};
const widgetHtml = (html, id) =>
  parseHTML(`<main>${html}</main>`).document.querySelector(`[data-widget="${id}"]`);

test('every built-in field is listed in renderOnChange, written in place (inPlace) or kept (blank: keep)', () => {
  const sayings = [];
  for (const w of BUILTIN_WIDGETS) {
    const listed = new Set([...ALWAYS_RENDER_ON_CHANGE, ...w.renderOnChange]);
    for (const key of w.renderOnChange) {
      const own = key.startsWith('config.')
        ? (w.config || []).some((c) => `config.${c.key}` === key)
        : (w.settings || []).some((s) => s.key === key);
      assert.ok(own || key.startsWith('config.'), `${w.type}: ${key} is not a field`);
    }
    const fields = [
      ...(w.settings || []).map((s) => [s.key, s]),
      ...(w.config || []).map((c) => [`config.${c.key}`, c]),
    ];
    for (const [key, f] of fields)
      if (!listed.has(key) && !f.inPlace && f.blank !== 'keep')
        sayings.push(`${w.type}: ${key} is none of renderOnChange, inPlace or blank: 'keep'`);
  }
  assert.deepEqual(sayings, []);
});

test('every built-in and template-only type declares renderOnChange (an empty list is valid)', () => {
  for (const w of [...BUILTIN_WIDGETS, ...TEMPLATE_WIDGETS])
    assert.ok(Array.isArray(w.renderOnChange), w.type);
  assert.deepEqual(widgetType('button').renderOnChange, ['config.icon']);
});

test('a widget definition with a bad renderOnChange is refused', () => {
  const ok = { type: 'quote', label: 'Quote', render: () => '' };
  assert.deepEqual(widgetProblems(ok), []);
  assert.deepEqual(widgetProblems({ ...ok, renderOnChange: ['text', 'config.tone'] }), []);
  assert.deepEqual(widgetProblems({ ...ok, renderOnChange: [] }), []);
  assert.match(widgetProblems({ ...ok, renderOnChange: 'text' })[0], /renderOnChange/);
  assert.match(widgetProblems({ ...ok, renderOnChange: [1] })[0], /renderOnChange/);
});

const WARN_NOLIST =
  'ewcms.config.mjs widgets: widget "x-nolist" has no renderOnChange: it is not registered. Add renderOnChange: [] if nothing needs a re-render, or list the keys that do.';

test('a type with no renderOnChange is not in the add-widget picker and logs the warning', () => {
  const listed = {
    type: 'x-listed',
    label: 'Listed',
    render: () => '<p>listed</p>',
    renderOnChange: [],
  };
  const missing = { type: 'x-nolist', label: 'No list', render: () => '<p>should not show</p>' };
  const [, seen] = warnings(() => registerWidgets([listed, missing], 'ewcms.config.mjs widgets'));
  try {
    const picker = Object.values(WIDGET_TYPES).map((w) => w.type);
    assert.ok(picker.includes('x-listed'));
    assert.ok(!picker.includes('x-nolist'));
    assert.equal(WIDGET_TYPES['x-nolist'], undefined);
    assert.deepEqual(seen, [WARN_NOLIST]);
  } finally {
    delete WIDGET_TYPES['x-listed'];
    delete WIDGET_TYPES['x-nolist'];
  }
});

test('an instance of a type with no renderOnChange is skipped on the published site, like an unknown type', () => {
  const missing = { type: 'x-nolist', label: 'No list', render: () => '<p>should not show</p>' };
  try {
    warnings(() => registerWidgets([missing], 'ewcms.config.mjs widgets'));
    const content = loadContent(SITE_A);
    const { routes } = buildRoutes(content);
    const page = routes.find((r) => r.path === '/about/');
    const ctx = { ...content, route: page, routes, curtains: {} };
    const body = (t) => [{ style: 'paragraph', text: [{ t }] }];
    const sections = [
      {
        id: 'sec-tnol',
        widgets: [
          lay({ id: 'wdg-tnol', type: 'x-nolist' }),
          lay({ id: 'wdg-tokx', type: 'text', body: body('kept') }),
        ],
      },
    ];
    const [out, seen] = warnings(() => renderSections(ctx, page, F, sections));
    assert.doesNotMatch(out, /should not show/);
    assert.match(out, /<p class="ts ts--paragraph" data-line="paragraph">kept<\/p>/);
    assert.match(seen.join('\n'), /unknown widget type "x-nolist"/);
    assert.deepEqual(checkContent(F, { version: 1, kind: 'page', id: 'pag-tnol', sections }), []);
    const ok = { ...missing, renderOnChange: [] };
    registerWidgets([ok], 'ewcms.config.mjs widgets');
    assert.equal(WIDGET_TYPES['x-nolist'], ok);
    warnings(() => registerWidgets([missing], 'ewcms.config.mjs widgets'));
    assert.equal(WIDGET_TYPES['x-nolist'], undefined);
  } finally {
    delete WIDGET_TYPES['x-nolist'];
  }
});

test('renderKeyOf: only what is listed, or bound to an item, changes it', () => {
  const key = (w) => renderKeyOf(w);
  const button = { id: 'wdg-a', type: 'button', label: 'Go', config: { link: { href: '/a/' } } };
  for (const next of [
    { ...button, label: 'Go on' },
    { ...button, label: undefined },
    { ...button, config: { link: { href: '/b/' } } },
    { ...button, config: { link: { page: 'pag-ab12' } } },
    { ...button, config: { ...button.config, enabled: false } },
    { ...button, config: { ...button.config, textOverflow: 'wrap' } },
    { ...button, layout: { base: { col: 3 } }, size: 'rows', motion: { animation: 'fade-in' } },
  ])
    assert.equal(key(next), key(button), JSON.stringify(next));
  assert.notEqual(key({ ...button, label: [{ property: 'title' }] }), key(button));
  assert.notEqual(key({ ...button, config: { link: [{ property: 'url' }] } }), key(button));
  assert.notEqual(key({ ...button, type: 'image' }), key(button));
  assert.notEqual(key({ ...button, source: { mode: 'item' } }), key(button));
  const image = { id: 'wdg-i', type: 'image', src: 'a.jpg', caption: 'x' };
  assert.notEqual(key({ ...image, src: 'b.jpg' }), key(image));
  assert.notEqual(key({ ...image, caption: 'y' }), key(image));
  const list = { id: 'wdg-l', type: 'list', source: { mode: 'all', from: 'people' }, config: {} };
  assert.notEqual(key({ ...list, config: { template: 'preset:row' } }), key(list));
  assert.equal(key({ ...list, config: { gap: 3 } }), key(list));
  const hero = { id: 'wdg-h', type: 'hero', title: 'Noor' };
  assert.equal(key({ ...hero, title: 'Noor V' }), key(hero));
  assert.equal(key({ ...hero, title: '' }), key(hero));
  assert.notEqual(key({ ...hero, title: undefined }), key(hero));
  assert.notEqual(key({ ...hero, images: [{ src: 'a.jpg' }] }), key(hero));
  assert.equal(key({ type: 'quote', text: 'a' }), key({ type: 'quote', text: 'b' }));
});

test('a section: its background image and fit render, its shade, place and tile do not', () => {
  const s = (background) => ({ id: 'sec-x', background, widgets: [] });
  const bg = { image: 'a.jpg', size: 'contain', shade: 50, place: 'center', tile: 25 };
  const key = sectionRenderKey(s(bg));
  assert.equal(sectionRenderKey(s({ ...bg, shade: 80, place: 'top', tile: 40 })), key);
  assert.notEqual(sectionRenderKey(s({ ...bg, image: 'b.jpg' })), key);
  assert.notEqual(sectionRenderKey(s({ ...bg, size: 'repeat' })), key);
  assert.notEqual(sectionRenderKey(s(undefined)), key);
  assert.equal(
    sectionRenderKey(s({ ...bg, size: undefined })),
    sectionRenderKey(s({ ...bg, size: 'cover' })),
  );
});

test('typing a Button URL: 28 keys, nothing renders, the link shows the last value (as rendered)', () => {
  const p = preview();
  const url = 'https://example.com/a/very-long-address';
  const ptr = '/sections/0/widgets/0/config/link';
  const links = [];
  for (let i = 1; i <= 28; i++) {
    const typed = url.slice(0, i);
    assert.equal(p.set(ptr, { href: typed }), true, `"${typed}" is patched in place`);
    assert.deepEqual(p.sync(), [], `"${typed}": nothing for /__editor/render`);
    links.push(p.view.querySelector('[data-widget="wdg-bttn"] a').getAttribute('href'));
  }
  assert.deepEqual(
    links,
    [...url.slice(0, 28)].map((_, i) => url.slice(0, i + 1)),
  );
  const data = p.store.current[F];
  assert.equal(
    norm(p.view.querySelector('[data-widget="wdg-bttn"]')),
    norm(widgetHtml(rendered(data, 'sec-aaaa'), 'wdg-bttn')),
  );
});

test('a Button link in place is as the render writes it: an address, a page, none, an anchor', () => {
  const aboutPage = aboutId ? [{ page: aboutId }] : [];
  for (const link of [
    { href: '' },
    { href: '#top' },
    { href: 'mailto:a@b.nl' },
    { href: 'https://example.com/' },
    { href: '/b/' },
    ...aboutPage,
    undefined,
  ]) {
    const p = preview();
    assert.equal(p.set('/sections/0/widgets/0/config/link', link), true, JSON.stringify(link));
    assert.deepEqual(p.sync(), []);
    assert.equal(
      norm(p.view.querySelector('[data-widget="wdg-bttn"]')),
      norm(widgetHtml(rendered(p.store.current[F], 'sec-aaaa'), 'wdg-bttn')),
      JSON.stringify(link),
    );
  }
});

test('an unsafe address is shown as "#" in place (the server refuses to render it)', () => {
  const p = preview();
  assert.equal(p.set('/sections/0/widgets/0/config/link', { href: 'javascript:alert(1)' }), true);
  assert.equal(p.view.querySelector('[data-widget="wdg-bttn"] a').getAttribute('href'), '#');
});

test('a link set with no edit (undo, redo, a rebase) is put in place too', () => {
  const p = preview();
  p.store.set(F, '/sections/0/widgets/0/config/link', { href: '/changed/' }, { source: 'panel' });
  assert.deepEqual(p.sync(), []);
  assert.equal(
    p.view.querySelector('[data-widget="wdg-bttn"] a').getAttribute('href'),
    '/changed/',
  );
  p.store.undo();
  assert.deepEqual(p.sync(), []);
  assert.equal(p.view.querySelector('[data-widget="wdg-bttn"] a').getAttribute('href'), '/about/');
});

test('what is listed still renders: an image, a caption, the hero style, a new widget', () => {
  const edit = (ptr, v) => {
    const p = preview();
    p.store.set(F, ptr, v, { source: 'panel' });
    return p.sync();
  };
  assert.deepEqual(edit('/sections/0/widgets/2/caption', 'Bye'), ['sec-aaaa']);
  assert.deepEqual(edit('/sections/0/widgets/2/src', 'places/x/01.jpg'), ['sec-aaaa']);
  assert.deepEqual(edit('/sections/0/widgets/1/style', 'behind'), ['sec-aaaa']);
  assert.deepEqual(edit('/sections/0/widgets/1/images', [{ src: 'a.jpg', x: 1, y: 1, w: 1 }]), [
    'sec-aaaa',
  ]);
  assert.deepEqual(edit('/sections/1/background', { image: 'a.jpg' }), ['sec-bbbb']);
  const p = preview();
  p.store.set(
    F,
    '/sections/1/widgets/2',
    { id: 'wdg-new1', type: 'button', label: 'New' },
    { source: 'panel' },
  );
  assert.deepEqual(p.sync(), ['sec-bbbb']);
  const q = preview();
  q.store.set(F, '/sections/1/name', 'Contact', { source: 'panel' });
  q.store.set(F, '/sections/0/widgets/0/label', 'Other', { source: 'panel' });
  q.store.set(
    F,
    '/sections/0/widgets/0/layout',
    { base: { col: 5, span: 20 } },
    { source: 'panel' },
  );
  q.store.set(F, '/sections/0/widgets/0/motion', { animation: 'fade-in' }, { source: 'panel' });
  assert.deepEqual(q.sync(), []);
});

test('delete: a widget just goes; the other sections stay untouched and the markers follow', () => {
  const p = preview();
  const [a, b] = [...p.view.querySelectorAll('[data-sec]')];
  const second = p.view.querySelector('[data-widget="wdg-bt03"]');
  const marker = (id) =>
    [...p.view.querySelector(`[data-widget="${id}"]`).querySelectorAll('[data-edit]')].map((el) =>
      el.getAttribute('data-edit'),
    );
  assert.deepEqual(marker('wdg-bt03'), [`${F}#/sections/sec-bbbb/widgets/wdg-bt03/label`]);
  p.store.remove(F, '/sections/1/widgets/0', { source: 'panel' });
  assert.deepEqual(p.sync(), [], 'no render');
  assert.equal(p.view.querySelector('[data-widget="wdg-bt02"]'), null, 'its element is gone');
  assert.equal(p.view.querySelectorAll('[data-sec]')[0], a);
  assert.equal(p.view.querySelectorAll('[data-sec]')[1], b);
  assert.equal(p.view.querySelector('[data-widget="wdg-bt03"]'), second);
  assert.deepEqual(marker('wdg-bt03'), [`${F}#/sections/sec-bbbb/widgets/wdg-bt03/label`]);
  assert.deepEqual(marker('wdg-bttn'), [`${F}#/sections/sec-aaaa/widgets/wdg-bttn/label`]);
  assert.deepEqual(p.sync(), []);
  assert.equal(p.set('/sections/1/widgets/0/label', 'Three!'), true);
  assert.equal(p.view.querySelector('[data-widget="wdg-bt03"] [data-edit]').textContent, 'Three!');
  p.store.undo();
  p.store.undo();
  assert.deepEqual(p.sync(), ['sec-bbbb']);
});

test('delete a section: the sections after it point at their new place, no render', () => {
  const p = preview();
  const b = p.view.querySelectorAll('[data-sec]')[1];
  p.store.remove(F, '/sections/0', { source: 'panel' });
  assert.deepEqual(p.sync(), []);
  assert.equal(p.view.querySelectorAll('[data-sec]').length, 1);
  assert.equal(p.view.querySelector('[data-sec]'), b);
  assert.deepEqual(
    [...b.querySelectorAll('[data-edit]')].map((el) => el.getAttribute('data-edit')),
    [
      `${F}#/sections/sec-bbbb/widgets/wdg-bt02/label`,
      `${F}#/sections/sec-bbbb/widgets/wdg-bt03/label`,
    ],
  );
});

test('moving a widget or a section keeps data-edit and data-bound', () => {
  const sections = two();
  sections[0].widgets[0] = { ...sections[0].widgets[0], label: [{ property: 'title' }] };
  const p = preview(sections);
  const refs = () =>
    [...p.view.querySelectorAll('[data-edit], [data-bound]')]
      .map(
        (el) =>
          `${el.closest('[data-widget]')?.dataset.widget}|${el.getAttribute('data-edit') || ''}|${el.getAttribute('data-bound') || ''}`,
      )
      .sort();
  const before = refs();
  assert.ok(
    before.some(
      (ref) =>
        ref.startsWith('wdg-bttn|') && ref.includes('/sections/sec-aaaa/widgets/wdg-bttn/label'),
    ),
  );
  const button = p.view.querySelector('[data-widget="wdg-bttn"]');
  const widgets = p.store.get(F, '/sections/sec-aaaa/widgets');
  p.store.set(F, '/sections/sec-aaaa/widgets', [...widgets].reverse(), {
    source: 'panel',
    structure: true,
  });
  assert.deepEqual(p.sync(), []);
  assert.equal(p.view.querySelector('[data-widget="wdg-bttn"]'), button);
  assert.deepEqual(refs(), before);
  const order = p.store.get(F, '/sections');
  p.store.set(F, '/sections', [...order].reverse(), { source: 'panel', structure: true });
  assert.deepEqual(p.sync(), []);
  assert.equal(p.view.querySelector('[data-widget="wdg-bttn"]'), button);
  assert.deepEqual(refs(), before);
});

test('the site name and the header labels are written in place, no reload', () => {
  const files = {
    [SITE]: { lang: 'en' },
    [LANG_SITE]: { name: 'Noor' },
    [HEADER]: { header: [{ label: 'Work', page: '/work/' }], cta: { show: true, label: 'Book' } },
  };
  const { document } = parseHTML(
    '<header data-header><a class="header__logo" href="/" aria-label="Noor, home">Noor</a></header>' +
      '<main data-router-view data-page-file="pages/pag-boha.json">' +
      '<section data-sec="sec-a"><div data-widget="wdg-h"><span data-edit="pages/pag-boha.json#/sections/sec-a/widgets/wdg-h/title" data-edit-type="words">Noor</span></div></section></main>',
  );
  const store = createStore();
  store.load({
    ...files,
    [F]: { sections: [{ id: 'sec-a', widgets: [{ id: 'wdg-h', type: 'hero' }] }] },
  });
  store.set(LANG_SITE, '/name', 'Eve Noor', { source: 'panel' });
  const write = (el, v) => (el.textContent = String(v));
  applySiteName(document, store, contentFromFiles(store.current), write);
  assert.equal(document.querySelector('.header__logo').textContent, 'Eve Noor');
  assert.equal(
    document.querySelector('.header__logo').getAttribute('aria-label'),
    'Eve Noor, home',
  );
  assert.equal(document.querySelector('[data-widget="wdg-h"] span').textContent, 'Eve Noor');
  const logo = document.querySelector('.header__logo');
  logo.innerHTML = '<img src="x.png">';
  store.set(LANG_SITE, '/name', 'Eve', { source: 'panel' });
  applySiteName(document, store, contentFromFiles(store.current), write);
  assert.ok(logo.querySelector('img'));
  assert.equal(logo.getAttribute('aria-label'), 'Eve, home');
  const a = { [SITE]: { name: 'a', lang: 'en' }, [HEADER]: files[HEADER] };
  assert.equal(siteKey(a), siteKey({ ...a, [SITE]: { name: 'b', lang: 'en' } }));
  assert.equal(
    needsReload([SITE], {
      site: siteKey(a) !== siteKey({ ...a, [SITE]: { ...a[SITE], name: 'b' } }),
    }),
    false,
  );
  assert.notEqual(siteKey(a), siteKey({ ...a, [SITE]: { name: 'a', lang: 'nl' } }));
  const cta = (label) => ({ [HEADER]: { ...files[HEADER], cta: { show: true, label } } });
  assert.equal(headerKey(cta('Book')), headerKey(cta('Book now')));
  assert.notEqual(headerKey(cta('Book')), headerKey(cta('')));
  const item = (label, all) => ({ [HEADER]: { header: [{ label, all, page: '/w/' }] } });
  assert.equal(headerKey(item('A', 'All')), headerKey(item('B', 'Everything')));
  assert.notEqual(headerKey(item('A', 'All')), headerKey(item('A', '')));
  const own = (labels, cta) => ({ [HEADER]: files[HEADER], [LANG_HEADER]: { labels, cta } });
  assert.equal(headerKey(own({ 'mn-a': 'A' })), headerKey(own({ 'mn-a': 'B' })));
  assert.notEqual(headerKey(own({ 'mn-a': 'A' })), headerKey(own({ 'mn-a': '' })));
  assert.notEqual(headerKey(own({}, { label: 'Book' })), headerKey(own({})));
  const named = (name, title) => ({ [SITE]: { lang: 'en' }, [LANG_SITE]: { name, title } });
  assert.equal(siteKey(named('a', 't')), siteKey(named('b', 't')));
  assert.notEqual(siteKey(named('a', 't')), siteKey(named('a', 'u')));
  assert.equal(needsReload([LANG_HEADER], { header: false }), false);
});
