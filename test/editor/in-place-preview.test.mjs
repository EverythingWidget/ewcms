import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { onGrid, template } from '../helpers/grid-helper.mjs';
import { editorRender } from '../helpers/editor-render.mjs';
import { readContentFiles } from '../../src/editor/server/local-data-layer.mjs';
import {
  ANIMATIONS,
  FOOTER,
  HEADER,
  IMAGES,
  ROUTES,
  SITE,
  STRINGS,
  pageFile,
  schemaFile,
  sourceFile,
  templateFile,
} from '../../src/render/content/files.js';
import { needsReload, routesFile, routesKey } from '../../src/editor/lib/needs-reload.js';
import { sectionsUsing, usesOf } from '../../src/widgets/list/template-uses.js';
import { PREVIEW_PAGE, templatePreviewPath } from '../../src/widgets/list/template-preview.js';
import {
  markRendered,
  patchTexts,
  swapSections,
  swapWidget,
  syncLayout,
} from '../../src/editor/overlay/layout-sync.js';
import { createStore } from '../../src/editor/store.js';
import { hrefOf } from '../../src/render/hrefs.js';
import { SITE_A } from '../fixtures/index.mjs';

const files = readContentFiles(SITE_A);
const people = sourceFile('people');

test('needsReload: the file decides; a source, schema or page only when the routes changed', () => {
  for (const f of [templateFile('tpl-ab12'), FOOTER, ANIMATIONS])
    assert.equal(needsReload([f], { routes: true }), false, f);
  for (const f of [HEADER, SITE, IMAGES, STRINGS]) assert.equal(needsReload([f]), true, f);
  for (const f of [people, schemaFile('people'), ROUTES, pageFile('about', files), pageFile('home', files)]) {
    assert.ok(routesFile(f), f);
    assert.equal(needsReload([f]), false, f);
    assert.equal(needsReload([f], { routes: true }), true, f);
  }
  assert.equal(needsReload(['settings/something-new.json']), true);
  assert.equal(needsReload([templateFile('tpl-ab12'), HEADER]), true);
  assert.equal(needsReload([]), false);
});

test("routesKey: items added, removed or moved, ids and the menu's names change it; other fields don't", () => {
  const key = routesKey(files);
  const edit = (fn) => {
    const next = structuredClone(files);
    fn(next);
    return routesKey(next);
  };
  const items = (f) => f[people].items;
  assert.equal(
    edit((f) => (items(f)[0].body = 'Another text')),
    key,
  );
  assert.equal(
    edit((f) => (items(f)[0].role = 'Photographer')),
    key,
  );
  assert.notEqual(
    edit((f) => items(f).push({ ...items(f)[0], id: 'new-one', title: 'New' })),
    key,
  );
  assert.notEqual(
    edit((f) => items(f).pop()),
    key,
  );
  assert.notEqual(
    edit((f) => (items(f)[0].id = 'someone-else')),
    key,
  );
  assert.notEqual(
    edit((f) => items(f).reverse()),
    key,
  );
  assert.notEqual(
    edit((f) => (items(f)[0].title = 'Noor V.')),
    key,
  );
  const unlisted = structuredClone(files);
  unlisted[HEADER].header = unlisted[HEADER].header.map(
    ({ children: _c, items: _i, ...rest }) => rest,
  );
  const before = routesKey(unlisted);
  unlisted[people].items[0].title = 'Noor V.';
  assert.equal(routesKey(unlisted), before);
  assert.notEqual(
    edit((f) => (f[pageFile('photography', f)].ownPage = false)),
    key,
  );
});

const card = (more = {}) =>
  template({
    name: 'Card',
    preview: { from: 'people', columns: 3 },
    widgets: onGrid([
      { type: 'image', role: 'image', src: [{ property: 'cover' }] },
      { type: 'text', role: 'title', body: [{ style: 'heading', text: [{ property: 'title' }] }] },
    ]),
    ...more,
  });
const list = (id, config, source) => ({ id, type: 'list', config, ...(source ? { source } : {}) });

test('sectionsUsing: the sections whose Lists use a template (through another template too) or a source', () => {
  const templates = {
    'tpl-ab12': card(),
    'tpl-cd34': template({ name: 'Group', widgets: [list('wdg-in', { template: 'tpl-ab12' })] }),
  };
  const doc = {
    sections: [
      {
        id: 'sec-one',
        widgets: [list('wdg-a', { template: 'tpl-ab12' }, { mode: 'all', from: 'people' })],
      },
      {
        id: 'sec-two',
        widgets: [list('wdg-b', { template: 'tpl-cd34' }, { mode: 'all', from: 'places' })],
      },
      { id: 'sec-three', widgets: [{ id: 'wdg-t', type: 'text', body: [] }] },
      {
        id: 'sec-four',
        widgets: [list('wdg-c', { template: 'preset:card' }, { mode: 'all', from: 'projects' })],
      },
    ],
  };
  assert.deepEqual(sectionsUsing(doc, { templates: ['tpl-ab12'] }, templates), ['sec-one', 'sec-two']);
  assert.deepEqual(sectionsUsing(doc, { templates: ['tpl-cd34'] }, templates), ['sec-two']);
  assert.deepEqual(sectionsUsing(doc, { sources: ['projects'] }, templates), ['sec-four']);
  assert.deepEqual(sectionsUsing(doc, { sources: ['places'] }, templates), ['sec-two']);
  assert.deepEqual(sectionsUsing(doc, {}, templates), []);
  assert.deepEqual(sectionsUsing(null, { templates: ['tpl-ab12'] }), []);
  const uses = usesOf(doc.sections[1].widgets, templates);
  assert.deepEqual([...uses.templates].sort(), ['tpl-ab12', 'tpl-cd34']);
});

test("the template editor's preview: its one List rendered again from its edits (editorRender)", () => {
  const T = templateFile('tpl-ab12');
  const session = 'tab-1';
  const drafts = { [session]: { [T]: card() } };
  const path = templatePreviewPath('tpl-ab12');
  const file = `pages/${PREVIEW_PAGE}.json`;
  const r = editorRender(SITE_A, { files: drafts[session], path, file, ids: ['sec-tplp'] });
  assert.equal(r.error, undefined, r.error);
  assert.match(r.html['sec-tplp'], /data-sec="sec-tplp"/);
  assert.match(r.html['sec-tplp'], /sec--item/);
  drafts[session][T] = card({ clickable: false });
  const again = editorRender(SITE_A, { files: drafts[session], path, file, ids: ['sec-tplp'] });
  assert.doesNotMatch(again.html['sec-tplp'], /<a class="li/);
  assert.ok(
    editorRender(SITE_A, { files: drafts[session], path, file: pageFile('about', files), ids: [] }).error,
  );
  assert.ok(
    editorRender(SITE_A, {
      files: drafts[session],
      path: templatePreviewPath('tpl-zz99'),
      file,
      ids: [],
    }).error,
  );
  assert.match(r.html['sec-tplp'], /data-cols="3"/);
  drafts[session][T] = card({ preview: { from: 'people', columns: 4 } });
  const cols = editorRender(SITE_A, { files: drafts[session], path, file, ids: ['sec-tplp'] });
  assert.equal(cols.error, undefined, cols.error);
  assert.match(cols.html['sec-tplp'], /data-cols="4"/);
});

test('swapSections: a page that is no file (the template preview) swaps each section in place', () => {
  const { document } = parseHTML(
    '<div data-router-view data-page-file="pages/__template.json"><section data-sec="sec-tplp">old</section><section data-sec="sec-x">x</section></div>',
  );
  const view = document.querySelector('[data-router-view]');
  swapSections(
    document,
    { current: {} },
    { 'sec-tplp': '<section data-sec="sec-tplp">new</section>' },
    view,
  );
  assert.equal(view.querySelector('[data-sec="sec-tplp"]').textContent, 'new');
  assert.equal(view.children.length, 2);
  assert.equal(view.firstElementChild.dataset.sec, 'sec-tplp');
});

test('swapWidget: a Text edit ended swaps only its widget, its section and the others stay (G3)', () => {
  const { document } = parseHTML(
    '<div data-router-view data-page-file="pages/pag-boha.json"><section data-sec="sec-a"><div data-widget="wdg-t" style="--fr: 3; --frs: 9">old</div><div data-widget="wdg-p"><img></div></section></div>',
  );
  globalThis.CSS ??= { escape: (v) => v };
  const view = document.querySelector('[data-router-view]');
  const sec = view.querySelector('[data-sec]');
  const img = view.querySelector('img');
  const store = { current: { 'pages/pag-boha.json': { sections: [{ id: 'sec-a', widgets: [] }] } } };
  const html = {
    'sec-a':
      '<section data-sec="sec-a"><div data-widget="wdg-t">new</div><div data-widget="wdg-p"><img></div></section>',
  };
  assert.equal(swapWidget(document, store, html, view, 'wdg-t'), true);
  assert.equal(view.querySelector('[data-widget="wdg-t"]').textContent, 'new');
  assert.equal(view.querySelector('[data-widget="wdg-t"]').style.getPropertyValue('--frs'), '9');
  assert.equal(view.querySelector('[data-sec]'), sec);
  assert.equal(view.querySelector('img'), img);
  assert.equal(swapWidget(document, store, { ...html, 'sec-b': '' }, view, 'wdg-t'), false);
  assert.equal(swapWidget(document, store, html, view, 'wdg-zz'), false);
});

function patchPage() {
  const F = 'pages/pag-boha.json';
  const { document } = parseHTML(
    `<div data-router-view data-page-file="${F}"><section data-sec="sec-a">` +
      `<div data-widget="wdg-b"><div class="buttonwidget"><a class="btn glass" href="/x"><span data-edit="${F}#/sections/0/widgets/0/label">Go</span></a></div></div>` +
      `<div data-widget="wdg-f"><h3 data-edit="${F}#/sections/0/widgets/1/title">Write</h3>` +
      `<p data-edit="${F}#/sections/0/widgets/1/body">Hi</p></div>` +
      `</section></div>`,
  );
  const store = createStore();
  store.load({
    [F]: {
      sections: [
        {
          id: 'sec-a',
          widgets: [
            { id: 'wdg-b', type: 'button', label: 'Go', config: { link: { href: '/x' } } },
            { id: 'wdg-f', type: 'form', title: 'Write', body: 'Hi', fields: [{ name: 'email', label: 'Email' }] },
          ],
        },
      ],
    },
  });
  const view = document.querySelector('[data-router-view]');
  markRendered(document, store, view);
  let edits = null;
  store.on((e) => (edits = e.edits));
  const set = (ptr, v) => {
    store.set(F, `/sections/0/widgets/${ptr}`, v, { source: 'panel', key: `text:${ptr}` });
    return edits;
  };
  const write = (el, v) => (el.textContent = String(v));
  const stale = () => [...syncLayout(document, store, { structure: true, root: view })];
  return { document, store, view, set, write, stale };
}

test('a label typed in its popup is patched into its element: no section render', () => {
  const { view, store, set, write, stale } = patchPage();
  const edits = set('0/label', 'Go on');
  assert.deepEqual(
    edits.map((e) => [e.ptr, e.before, e.after]),
    [['/sections/0/widgets/0/label', 'Go', 'Go on']],
  );
  assert.equal(patchTexts(view, store, edits, write), true);
  assert.equal(view.querySelector('[data-widget="wdg-b"] span').textContent, 'Go on');
  assert.deepEqual(stale(), []);
  assert.equal(patchTexts(view, store, set('0/label', 'Go on!'), write), true);
  assert.equal(view.querySelector('[data-widget="wdg-b"] span').textContent, 'Go on!');
  assert.deepEqual(stale(), []);
  assert.equal(patchTexts(view, store, set('1/body', 'Hello'), write), true);
  assert.deepEqual(stale(), []);
});

test('what the patch cannot show renders the section as before (G13)', () => {
  let p = patchPage();
  const href = (link) => hrefOf({ routes: [] }, link);
  const link = (v) => patchTexts(p.view, p.store, p.set('0/config/link', v), p.write, { href });
  assert.equal(link({ href: '/y' }), true);
  assert.equal(p.view.querySelector('a.btn').getAttribute('href'), '/y');
  assert.deepEqual(p.stale(), []);
  assert.equal(patchTexts(p.view, p.store, p.set('0/label', 'Go on'), p.write), true);
  assert.deepEqual(p.stale(), []);
  p = patchPage();
  assert.equal(patchTexts(p.view, p.store, p.set('1/fields', [{ name: 'a', label: 'A' }]), p.write), false);
  assert.deepEqual(p.stale(), ['sec-a']);
  p = patchPage();
  assert.equal(patchTexts(p.view, p.store, p.set('0/label', ''), p.write), true);
  assert.equal(patchTexts(p.view, p.store, p.set('0/label', undefined), p.write), true);
  assert.deepEqual(p.stale(), []);
  p = patchPage();
  assert.equal(patchTexts(p.view, p.store, p.set('1/title', undefined), p.write), false);
  assert.deepEqual(p.stale(), ['sec-a']);
  p = patchPage();
  assert.equal(patchTexts(p.view, p.store, p.set('1/title', 'Noor V'), p.write), true);
  assert.deepEqual(p.stale(), []);
  p = patchPage();
  assert.equal(patchTexts(p.view, p.store, p.set('1/submit', 'Send now'), p.write), false);
  assert.equal(patchTexts(p.view, p.store, null, p.write), false);
});

