// #172: the form resolver. The `form` query parameter gives the right form JSON.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveForm, resolveFormFallback, languageOfPath } from '../src/editor/forms/resolve.js';
import { editorHref } from '../src/editor/lib/editor-url.js';
import { formSchemaProblems, readFormSchema } from '../src/editor/forms/schema.js';
import { areaOf } from '../src/editor/areas.js';

const widget = (id, type = 'text') => ({ id, type, body: [] });
const page = (id, sections) => ({ version: 1, kind: 'page', id, sections });

const en = {
  'routes.json': { version: 1, routes: { '/': 'pag-home', '/about/': 'pag-lyos' } },
  'pages/pag-lyos.json': page('pag-lyos', [
    { id: 'sec-ud3l', widgets: [widget('wdg-ab7l'), widget('wdg-btn1', 'button')] },
  ]),
  'pages/pag-home.json': page('pag-home', [{ id: 'sec-home', widgets: [widget('wdg-shared')] }]),
  'footer.json': { version: 1, sections: [{ id: 'sec-foot', widgets: [widget('wdg-foot')] }] },
  'header.json': { version: 1, header: [{ id: 'mn-about', page: 'pag-lyos' }] },
  'templates/tpl-pers.json': {
    version: 1,
    sections: [{ id: 'sec-tpl1', widgets: [widget('wdg-tpl1')] }],
  },
  'synced/sy-sync1.json': {
    version: 1,
    kind: 'synced',
    sections: [{ id: 'sec-sy01', widgets: [widget('wdg-sy01')] }],
  },
  'sources/people.json': { version: 1, items: [{ id: 'noor-vermeer', title: 'Noor' }] },
  'images.json': { version: 1, images: { 'photos/a b.webp': {}, 'about/x.jpg': {} } },
};
const nl = {
  ...en,
  'pages/pag-home.json': page('pag-home', [{ id: 'sec-nlhm', widgets: [widget('wdg-nlhm')] }]),
};
const one = { content: en };
const many = { contents: { en, nl }, languages: ['en', 'nl'] };

test("#172: pag-lyos gives that page's settings form; /style and /motion give Page style and Page motion", () => {
  const s = resolveForm('pag-lyos', one);
  assert.equal(s.target.kind, 'page-settings');
  assert.equal(s.target.file, 'pages/pag-lyos.json');
  assert.equal(resolveForm('pag-lyos/style', one).target.kind, 'page-style');
  assert.equal(resolveForm('pag-lyos/motion', one).target.kind, 'page-motion');
});

test('#172: a widget id gives its form, with its fields and the default Content tab', () => {
  const w = resolveForm('wdg-ab7l', one);
  assert.equal(w.target.kind, 'widget');
  assert.equal(w.target.file, 'pages/pag-lyos.json');
  assert.deepEqual(w.target.base, ['sections', 0, 'widgets', 0]);
  assert.equal(w.tab, 'content');
  assert.deepEqual(
    w.tabs.map((t) => t.id),
    ['content', 'layout'],
  );
  assert.equal(resolveForm('wdg-ab7l/layout/width', one).tab, 'layout');
  assert.equal(resolveForm('wdg-ab7l/layout/width', one).field, 'width');
  for (const [id, file] of [
    ['wdg-foot', 'footer.json'],
    ['wdg-tpl1', 'templates/tpl-pers.json'],
    ['wdg-sy01', 'synced/sy-sync1.json'],
  ])
    assert.equal(resolveForm(id, one).target.file, file);
});

test('#172: sections, menu items, templates and synced sections give their forms', () => {
  assert.equal(resolveForm('sec-ud3l', one).tab, 'layout');
  assert.equal(resolveForm('sec-ud3l/style', one).tab, 'style');
  assert.equal(resolveForm('mn-about', one).target.kind, 'menu-item');
  assert.equal(resolveForm('tpl-pers', one).target.kind, 'template');
  assert.equal(resolveForm('sy-sync1', one).target.kind, 'synced');
});

test("#172: source/people/noor-vermeer gives that item's form; the old plural sources/ still works", () => {
  const s = resolveForm('source/people/noor-vermeer', one);
  assert.equal(s.target.kind, 'source-item');
  assert.equal(s.target.index, 0);
  assert.equal(resolveForm('source/people/noor-vermeer/title', one).field, 'title');
  assert.equal(
    resolveForm('sources/people/noor-vermeer', { ...one, param: 'dialog' }).target.item,
    'noor-vermeer',
  );
  assert.equal(resolveForm('source/people/nobody', one), null);
});

test("#172: media/<key> gives that image's form; the key keeps its / and spaces; media alone opens at=media", () => {
  const m = resolveForm('media/photos/a b.webp', one);
  assert.equal(m.target.key, 'photos/a b.webp');
  assert.equal(resolveForm('media/photos/a%20b.webp', one).target.key, 'photos/a b.webp');
  assert.deepEqual(resolveForm('media', one), { at: 'media' });
  assert.equal(resolveForm('media/missing.jpg', one), null);
});

test('#172: typography gives the typography form, and header fills its default tab', () => {
  assert.equal(resolveForm('typography', one).form, 'typography');
  assert.equal(resolveForm('header', one).tab, 'menu');
  assert.equal(resolveForm('header/style', one).tab, 'style');
});

test('#172: an unknown path gives nothing', () => {
  for (const v of [
    '',
    'nope',
    'wdg-zzzz',
    'pag-zzzz',
    'sec-zzzz',
    'pag-lyos/style/x',
    'source/people',
    'typography/a/b/c',
  ])
    assert.equal(resolveForm(v, one), null, v);
});

test('#172: ids resolve within the language of the page path prefix', () => {
  assert.equal(languageOfPath('/nl/about/', ['en', 'nl']), 'nl');
  assert.equal(languageOfPath('/about/', ['en', 'nl']), 'en');
  assert.equal(resolveForm('wdg-nlhm', { ...many, path: '/nl/' }).target.id, 'wdg-nlhm');
  assert.equal(resolveForm('wdg-nlhm', { ...many, path: '/' }), null);
  assert.equal(resolveForm('wdg-shared', { ...many, path: '/nl/' }), null);
  assert.equal(resolveForm('wdg-shared', { ...many, path: '/' }).target.id, 'wdg-shared');
});

test('#172: old dialog= links still resolve', () => {
  const d = { ...one, param: 'dialog' };
  assert.equal(resolveForm('media/about/x.jpg', d).target.key, 'about/x.jpg');
  assert.deepEqual(resolveForm('media', d), { at: 'media' });
  assert.equal(resolveForm('about', d).form, 'about');
  assert.equal(resolveForm('page-settings', { ...d, path: '/about/' }).target.id, 'pag-lyos');
  assert.equal(resolveForm('widgets', d), null);
});

test('#172: form stays readable right after edit in editor links', () => {
  const u = new URL('http://x/about/?form=source/people/noor-vermeer&edit&at=page');
  assert.equal(editorHref(u), '/about/?edit&at=page&form=source/people/noor-vermeer');
});

test('#175 Part 4b: color, typography and layout are inline theme.json forms from their declared schemas', async () => {
  for (const name of areaOf('theme').at.subs) {
    const declared = (await import('../src/editor/forms/' + name + '.form.schema.json')).default;
    assert.deepEqual(formSchemaProblems(declared), [], name);
    const s = readFormSchema(declared);
    const f = resolveForm(name, one);
    assert.equal(f.form, name);
    assert.deepEqual([f.title, f.save, f.surface], [s.title, 'theme.json', 'inline'], name);
    assert.deepEqual(f.tabs, [], name + ' has no tabs');
    assert.deepEqual(f.target, { kind: 'named', name });
  }
});

test('#175 Part 4c: source/<source>/properties is that source’s Properties form, saved into its schema file', async () => {
  const declared = (await import('../src/editor/forms/source-properties.form.schema.json')).default;
  assert.deepEqual(formSchemaProblems(declared), []);
  const f = resolveForm('source/people/properties', one);
  assert.equal(f.form, 'source-properties');
  assert.deepEqual(
    [f.title, f.save, f.surface],
    ['Properties', 'sources/people.schema.json', 'inline'],
  );
  assert.deepEqual(f.target, {
    kind: 'source-properties',
    file: 'sources/people.json',
    source: 'people',
  });
  assert.equal(resolveForm('source/nobody/properties', one), null, 'an unknown source has none');
  const ns = (await import('../src/editor/forms/new-source.form.schema.json')).default;
  assert.deepEqual(formSchemaProblems(ns), []);
});

test('#175 Part 4d: a library animation is an inline animations.json form from its declared schema', async () => {
  const declared = (await import('../src/editor/forms/animation.form.schema.json')).default;
  assert.deepEqual(formSchemaProblems(declared), []);
  const s = readFormSchema(declared);
  const content = { 'animations.json': { animations: { 'fade-up': {}, 'a b/c': {} } } };
  const f = resolveForm('animation/fade-up', { content });
  assert.equal(f.form, 'animation');
  assert.deepEqual([f.title, f.save, f.surface], [s.title, 'animations.json', 'inline']);
  assert.deepEqual(f.target, { kind: 'animation', name: 'fade-up' });
  assert.equal(resolveForm('animation/a%20b%2Fc', { content }).target.name, 'a b/c');
  assert.equal(resolveForm('animation/nope', { content }), null, 'not in the library');
  assert.equal(resolveForm('animation', { content }), null, 'no name');
});

test('#176: a stale path resolves to its nearest live step: field -> tab -> form, null when the form is gone', () => {
  const at = (p) => resolveFormFallback(p, one)?.form ?? null;
  assert.equal(at('wdg-ab7l/content/gone'), 'wdg-ab7l/content', 'missing field: its tab');
  assert.equal(at('wdg-ab7l/content/body'), 'wdg-ab7l/content/body', 'a live field stays');
  assert.equal(at('site-settings/gone'), 'site-settings', 'missing tab: the form');
  assert.equal(at('header/gone/x'), 'header', 'missing tab and field: the form');
  assert.equal(at('site-settings/seo'), 'site-settings/seo');
  assert.equal(at('wdg-gone/layout'), null, 'missing form: none');
  assert.equal(at('source/people/gone'), null);
});

test('#202: source/<source>/items/<item>[/<field>] is the item; items named properties or items open cleanly; old links still resolve', () => {
  const content = {
    ...en,
    'sources/people.json': {
      version: 1,
      items: [
        { id: 'noor-vermeer', title: 'Noor' },
        { id: 'properties', title: 'Props' },
        { id: 'items', title: 'Items' },
      ],
    },
  };
  const o = { content };
  const item = (p) => {
    const f = resolveForm(p, o);
    return f?.target.kind === 'source-item' ? [f.target.item, f.field || ''] : (f?.form ?? null);
  };
  assert.deepEqual(item('source/people/items/noor-vermeer'), ['noor-vermeer', '']);
  assert.deepEqual(item('source/people/items/noor-vermeer/title'), ['noor-vermeer', 'title']);
  assert.deepEqual(item('source/people/items/properties'), ['properties', '']);
  assert.deepEqual(item('source/people/items/items'), ['items', '']);
  assert.deepEqual(item('source/people/items/properties/title'), ['properties', 'title']);
  assert.equal(resolveForm('source/people/properties', o).form, 'source-properties');
  // old links, read-only compat
  assert.deepEqual(item('source/people/noor-vermeer'), ['noor-vermeer', '']);
  assert.deepEqual(item('source/people/noor-vermeer/title'), ['noor-vermeer', 'title']);
  assert.deepEqual(
    item('source/people/items'),
    ['items', ''],
    'an old link to the item named items',
  );
  assert.equal(
    resolveForm('sources/people/noor-vermeer', { ...o, param: 'dialog' }).target.item,
    'noor-vermeer',
  );
  assert.equal(resolveForm('source/people/items/nobody', o), null);
  assert.equal(resolveForm('source/people/items/noor-vermeer/title/x', o), null);
});
