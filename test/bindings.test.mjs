import { isRootFile } from '../src/render/files.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadContent } from '../src/cli/content.mjs';
import { save } from '../src/editor/server/local-data-layer.mjs';
import * as render from '../src/render/render.js';
import { buildRoutes } from '../src/render/routes.js';
import { setEditable } from '../src/render/helpers.js';
import { checkContent } from '../src/render/validate.js';
import { WIDGET_TYPES } from '../src/widgets/index.js';
import { newWidget, newSection, renderSections } from '../src/render/layout/index.js';
import {
  propertyTypeOf,
  bindingProblems,
  resolve,
  resolveWidget,
} from '../src/render/layout/bindings.js';
import { isSegments, isWhole, parseTyped, typedText } from '../src/render/layout/segments.js';
import { createStore } from '../src/editor/store.js';
import { widgetItems } from '../src/render/layout/source.js';
import { SITE_A } from './fixtures/index.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

const content = loadContent(SITE_A);
const { routes } = buildRoutes(content);
const noor = content.sources.people.find((p) => p.id === 'noor-vermeer');

test('resolve: custom values stay, [{ field }] takes the whole value, a format wraps text', () => {
  const o = { item: noor };
  assert.equal(resolve('Plain text', { ...o, def: { type: 'text' } }), 'Plain text');
  assert.equal(resolve([{ property: 'title' }], { ...o, def: { type: 'text' } }), 'Noor Vermeer');
  assert.equal(resolve([{ property: 'images' }], { ...o, def: { list: 'image' } }), noor.images);
  // a list of { src } (the hero's placed images) gets the paths as { src }
  assert.deepEqual(
    resolve([{ property: 'images' }], { ...o, def: { list: { src: 'image' } } }),
    noor.images.map((src) => ({ src })),
  );
  assert.equal(
    resolve([{ property: 'year', format: '({value}) {value}' }], { ...o, def: { type: 'text' } }),
    `(${noor.year}) ${noor.year}`,
  );
  // a list of objects: each subkey can be bound
  assert.deepEqual(
    resolve([{ label: 'Role', value: [{ property: 'role' }] }], {
      ...o,
      def: { list: { label: { type: 'text' }, value: { type: 'text' } } },
    }),
    [{ label: 'Role', value: noor.role }],
  );
  // HTML stays text: the widgets escape it as before
  assert.equal(resolve([{ property: 'title' }], { item: { title: '<b>' }, def: {} }), '<b>');
});

test('resolve: a missing field is empty ({name} in the editor preview); a data set counts with {set.@count}', () => {
  const o = { item: noor, def: { type: 'text' } };
  assert.equal(resolve([{ property: 'nope' }], o), '');
  assert.equal(resolve([{ property: 'title' }], { ...o, item: null }), '');
  // an empty value stays empty: no format around nothing
  assert.equal(resolve([{ property: 'nope', format: 'x {value}' }], o), '');
  assert.deepEqual(resolve([{ property: 'images' }], { ...o, item: null, def: { list: {} } }), []);
  assert.equal(resolve([{ property: 'role' }], { item: {}, def: {} }), '');
  // the editor's preview shows what can't be filled, only in text
  const p = { ...o, placeholders: true };
  assert.equal(resolve([{ property: 'title' }], { ...p, item: null }), '{title}');
  assert.equal(resolve([{ t: 'By ' }, { property: 'x' }], { ...p, item: null }), 'By {x}');
  assert.equal(resolve([{ property: 'x' }], { ...p, item: null, def: { type: 'image' } }), '');
  // several fields in one text; a list is its length, an empty list 0
  const sources = { people: Array(12).fill({}), none: [] };
  assert.equal(
    resolve(
      [
        { property: 'people.@count' },
        { t: ' people, ' },
        { property: 'none.@count' },
        { t: ' places' },
      ],
      { ...o, item: null, sources },
    ),
    '12 people, 0 places',
  );
  // a bare name is never a data set: {people} is the item's field, empty when it has none
  assert.equal(resolve([{ property: 'people' }], { ...o, item: null, sources }), '');
  assert.equal(
    resolve([{ property: 'images' }, { t: ' images' }], o),
    `${noor.images.length} images`,
  );
  // an item's field named like a data set: {people} is the field, {people.@count} the count
  const both = { ...o, item: { people: 'x' }, sources };
  assert.equal(resolve([{ property: 'people' }], both), 'x');
  assert.equal(resolve([{ property: 'people.@count' }], both), '12');
});

test('parts: typed {name} and a picked property are the same parts; {{ and }} are literal braces', () => {
  const picked = [{ t: 'By ' }, { property: 'name' }, { t: ', ' }, { property: 'year' }];
  assert.deepEqual(parseTyped('By {name}, {year}'), picked);
  assert.equal(typedText(picked), 'By {name}, {year}');
  assert.equal(parseTyped('{{name}'), '{name}');
  assert.equal(parseTyped('{{name}}'), '{name}');
  assert.equal(parseTyped('a }} b'), 'a } b');
  assert.equal(parseTyped('a } b'), 'a } b'); // a lone } is text
  assert.deepEqual(parseTyped('{{{name}}}'), [{ t: '{' }, { property: 'name' }, { t: '}' }]);
  assert.equal(parseTyped('plain'), 'plain');
  // typed back: every brace of the text doubled, so it reads the same again
  assert.equal(typedText('a {b}'), 'a {{b}}');
  assert.equal(typedText([{ t: '{' }, { property: 'n' }, { t: '}' }]), '{{{n}}}');
  for (const v of ['a {b}', 'x } y {{', [{ t: '} ' }, { property: 'n' }, { t: ' {' }]])
    assert.deepEqual(parseTyped(typedText(v)), v);
});

test('resolveWidget: bound fields and config links resolved; an unbound widget is the same object', () => {
  // a type with a text, a multi-line text and a link (the registry's have one or two of them)
  const t = {
    settings: [{ key: 'title' }, { key: 'body', type: 'multiline' }],
    config: [{ key: 'link', type: 'link' }],
  };
  const plain = { ...newWidget('button', new Set()), title: 'Hi' };
  assert.equal(resolveWidget(plain, t, { item: noor, source: 'people', ctx: content }), plain);
  const bound = {
    ...plain,
    title: [{ property: 'title' }],
    body: [{ property: 'role', format: '{value} in Amsterdam' }],
    config: { link: [{ property: 'id' }] },
  };
  const out = resolveWidget(bound, t, { item: noor, source: 'people', ctx: content });
  assert.equal(out.title, 'Noor Vermeer');
  assert.equal(out.body, `${noor.role} in Amsterdam`);
  assert.equal(out.config.link, noor.id);
  assert.deepEqual(bound.title, [{ property: 'title' }]); // not changed in place
  assert.equal(propertyTypeOf(t.settings[0]), 'text');
  assert.equal(
    propertyTypeOf(WIDGET_TYPES.hero.settings.find((f) => f.key === 'images')),
    'images',
  );
  assert.equal(propertyTypeOf(WIDGET_TYPES.form.settings.find((f) => f.key === 'fields')), null);
  assert.equal(propertyTypeOf({ key: 'link', type: 'link' }, { config: true }), 'link');
  assert.ok(
    isSegments([{ property: 'a' }]) &&
      !isSegments('{a}') &&
      !isSegments([{ t: 'a' }]) &&
      !isSegments([]),
  );
  assert.ok(isWhole([{ property: 'a' }]) && !isWhole([{ property: 'a', format: '{value}!' }]));
});

test("item resolution: Item picks one, From URL the page's matches, None nothing", () => {
  const daan = content.sources.people.find((p) => p.id === 'daan-okafor');
  const item = { source: { mode: 'item', from: 'people', id: 'daan-okafor' } };
  assert.equal(widgetItems(content, {}, item).item, daan);
  assert.equal(widgetItems(content, {}, item).source, 'people');
  const url = {
    source: {
      mode: 'url',
      where: { op: 'and', rules: [{ param: 'person', property: 'id' }] },
    },
  };
  // its list: the page route's source
  const at = (person) => ({ params: { person }, source: 'people' });
  assert.equal(widgetItems(content, at('noor-vermeer'), url).item, noor);
  assert.equal(widgetItems(content, at('nobody'), url).item, null);
  assert.equal(widgetItems(content, { params: { person: 'noor-vermeer' } }, url).item, null);
  const missing = { source: { mode: 'item', from: 'people', id: 'itm-zzzz' } };
  assert.equal(widgetItems(content, {}, missing).item, null);
  assert.equal(widgetItems(content, {}, {}).item, null);
  assert.equal(widgetItems(content, {}, {}).source, null);
});

test("[param] templates: a From URL List shows each item's title and body", () => {
  for (const route of routes.filter((r) => r.album)) {
    const html = render.renderRoute(route, content).body;
    const a = route.album;
    assert.match(html, /class="list/);
    assert.match(
      html,
      new RegExp(a.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&/g, '&amp;')),
      route.path,
    );
    if (a.body) {
      const snippet = a.body.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      assert.match(html, new RegExp(snippet), route.path);
    }
  }
  // in the editor: the same item title is in the preview (the List's preset fills it)
  setEditable(true);
  try {
    const route = routes.find((r) => r.album);
    const html = render.renderRoute(route, content, { editable: true }).body;
    assert.match(html, /class="list/);
    assert.match(html, new RegExp(route.album.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  } finally {
    setEditable(false);
  }
});

test('a normal page: a widget with an item; without one its bound fields are empty', () => {
  const ids = new Set();
  // a Text widget's field runs (src/render/text.js): the item's fields in its lines
  const heading = {
    ...newWidget('text', ids),
    body: [
      { style: 'label', text: [{ t: 'Featured' }] },
      { style: 'title', text: [{ property: 'title', format: '{value}, model' }] },
      { style: 'paragraph', text: [{ property: 'body' }] },
    ],
  };
  const page = [newSection(ids, [heading])];
  // a Text shows the item its page shows (no source of its own)
  const withItem = { id: 'x', album: noor, source: 'people' };
  const html = renderSections(content, withItem, 'pages/pag-xpage.json', page);
  assert.match(html, /Noor Vermeer, model/);
  assert.match(html, new RegExp(noor.body.slice(0, 20)));
  const empty = renderSections(content, { id: 'x' }, 'pages/pag-xpage.json', page);
  assert.doesNotMatch(empty, /Noor/);
  // every field part missing: the widget isn't on the site (its own text "Featured" too)
  assert.doesNotMatch(empty, /Featured|wgt--text/);
  // one of two missing: the rest shows, the missing part is empty
  heading.body[2].text = [{ t: 'Agent: ' }, { property: 'zz' }, { t: '.' }];
  const some = renderSections(content, withItem, 'pages/pag-xpage.json', page);
  assert.match(some, /Noor Vermeer, model/);
  assert.match(some, /Agent: \./);
  assert.doesNotMatch(some, /data-no-value/);
  heading.body[2].text = [{ property: 'body' }];
  setEditable(true);
  try {
    const ed = renderSections(content, { id: 'x' }, 'pages/pag-xpage.json', page);
    assert.match(ed, /data-property="title" data-format="\{value\}, model" data-unknown>\{title\}/);
    // every field missing: dimmed in the editor, with the names (no layout change)
    assert.match(ed, /data-no-value="No value for \{title\}, \{body\}"/);
  } finally {
    setEditable(false);
  }
});

test('bindingProblems: schema-aware errors and warnings', () => {
  const ids = new Set();
  // a Text widget: its title line one field (src/render/text.js), or a text
  const widget = ({ title, ...patch }) => ({
    ...newWidget('text', ids),
    body: [
      {
        style: 'title',
        text: [
          typeof title === 'string'
            ? { t: title }
            : {
                property: title[0].property,
                ...(title[0].format ? { format: title[0].format } : {}),
              },
        ],
      },
    ],
    ...patch,
  });
  // a Text shows its page's item: on the people [person] page {title} is the person's, on a plain page there is none
  const person = 'photography/people/[person]';
  const c = {
    ...content,
    pages: {
      ...content.pages,
      [person]: {
        ...content.pages[person],
        sections: [
          newSection(ids, [
            widget({ title: [{ property: 'title' }] }),
            widget({ title: [{ property: 'nope' }] }),
            widget({ title: [{ property: 'images' }] }), // a list in a text: its length
            widget({ title: [{ property: 'title', format: '{value}!' }] }),
            // a leftover source on a Text is ignored
            widget({
              title: [{ property: 'title' }],
              source: { mode: 'item', from: 'nope', id: 'x-y' },
            }),
            widget({ title: [{ property: 'people.@count' }] }),
            widget({ title: [{ property: 'people.noor-vermeer.role' }] }),
            widget({ title: [{ property: 'people.nobody.role' }] }),
            widget({ title: [{ property: 'people.noor-vermeer.nope' }] }),
            widget({ title: [{ property: 'nowhere.@count' }] }),
            widget({ title: [{ property: 'people.@total' }] }),
            widget({ title: [{ property: 'people' }] }), // no longer a count: a field the person lacks
          ]),
        ],
      },
      x: {
        sections: [
          newSection(ids, [
            widget({ title: [{ property: 'title' }] }),
            widget({ title: [{ property: 'people.@count' }] }),
          ]),
        ],
      },
    },
  };
  const out = bindingProblems(c, { types: WIDGET_TYPES });
  const at = (j, page) =>
    out
      .filter(
        (p) =>
          new RegExp(`widget ${j + 1}\\b`).test(p.message) &&
          (page === 'x') === p.message.includes('pages/x.json'),
      )
      .map((p) => p.level);
  const levels = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((j) => at(j, person));
  assert.deepEqual(levels, [
    [],
    ['error'],
    [],
    [],
    [],
    [],
    [],
    ['error'],
    ['error'],
    ['error'],
    ['error'],
    ['error'],
  ]);
  assert.deepEqual(at(0, 'x'), ['error']); // no item on this page: {title} has nothing
  assert.deepEqual(at(1, 'x'), []); // a count needs no item
  assert.match(
    out.find((p) => p.message.includes('pages/x.json') && /widget 1\b/.test(p.message)).message,
    /page shows none/,
  );
  // the site's own pages: nothing wrong
  assert.deepEqual(render.bindingChecks(content), []);
});

test('validation: the shape of bindings and items', () => {
  const ids = new Set();
  const page = (patch, type = 'button') => ({
    version: 1,
    kind: 'page',
    id: 'pag-t004',

    sections: [newSection(ids, [{ ...newWidget(type, ids), ...patch }])],
  });
  const F = 'pages/pag-xpage.json';
  assert.deepEqual(
    checkContent(F, page({ label: [{ property: 'role', format: 'A {value}' }] })),
    [],
  );
  assert.deepEqual(checkContent(F, page({ config: { link: [{ property: 'id' }] } })), []);
  assert.deepEqual(
    checkContent(F, page({ source: { mode: 'item', from: 'people', id: 'itm-aaaa' } })),
    [],
  );
  const one = (p, type) => checkContent(F, page(p, type)).join('; ');
  assert.match(one({ label: [{ property: '' }] }), /"label.0" must be \{ "t"/);
  assert.match(one({ label: [{ property: 'a', x: 1 }] }), /"label.0" must be \{ "t"/);
  // the old shape: a clear error, no silent fallback
  assert.match(one({ label: { bind: 'a' } }), /must be segments now: \[\{ "property"/);
  assert.match(one({ item: 'people' }), /"item" must be/);
  assert.match(one({ item: { source: 'People!', id: 'itm-aaaa' } }), /"item" must be/);
  assert.match(
    one({ fields: [{ property: 'body' }] }, 'form'),
    /"fields" must be a list of its own/,
  );
  assert.match(
    one({ src: [{ property: 'cover', format: '{value}.jpg' }] }, 'image'),
    /"src" must be one property/,
  );
  assert.match(
    one({ label: [{ property: 'a', format: 'no value' }] }),
    /"label.0.format" must be a text with \{value\}/,
  );
});

test('Save refuses bindings that do not fit the schema', () => {
  const root = tempDir('bindings-');
  for (const f of [
    'site.json',
    'animations.json',
    'sources/people.json',
    'sources/people.schema.json',
  ]) {
    fs.mkdirSync(path.dirname(path.join(root, isRootFile(f) ? 'content' : 'content/en', f)), {
      recursive: true,
    });
    fs.copyFileSync(
      path.join(SITE_A, isRootFile(f) ? 'content' : 'content/en', f),
      path.join(root, isRootFile(f) ? 'content' : 'content/en', f),
    );
  }
  const F = 'pages/pag-xpage.json';
  fs.mkdirSync(path.join(root, 'content/en/pages'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'content/en', F),
    '{ "version": 1, "kind": "page", "id": "pag-xpage" }',
  );
  fs.writeFileSync(
    path.join(root, 'content/routes.json'),
    '{ "version": 1, "routes": { "/x/": "pag-xpage" } }',
  );
  const ids = new Set();
  const page = (title) => ({
    version: 1,
    kind: 'page',
    id: 'pag-xpage',

    sections: [
      newSection(ids, [
        {
          ...newWidget('button', ids),
          label: title,
          source: { mode: 'item', from: 'people', id: 'noor-vermeer' },
        },
      ]),
    ],
  });
  assert.equal(save(root, { [F]: page([{ property: 'title' }]) }).status, 200);
  const bad = save(root, { [F]: page([{ property: 'nope' }]) });
  assert.equal(bad.status, 400);
  assert.match(bad.body.error, /people has no property "nope"/);
  assert.equal(save(root, { [F]: page([{ property: 'images' }]) }).status, 400);
  // a schema change that breaks a saved page's binding is refused too
  const schema = JSON.parse(
    fs.readFileSync(path.join(root, 'content/en/sources/people.schema.json')),
  );
  fs.writeFileSync(path.join(root, 'content/en', F), JSON.stringify(page([{ property: 'role' }])));
  const without = { ...schema, properties: schema.properties.filter((f) => f.key !== 'role') };
  assert.equal(save(root, { 'sources/people.schema.json': without }).status, 400);
});

test('undo: typing in one field is one step until it is left (seal) or a pause', () => {
  const store = createStore();
  store.load({ 'a.json': { n: 1 } });
  for (const n of [4, 40, 401]) store.set('a.json', '/n', n, { key: 'num' });
  store.seal(); // blur / Enter
  for (const n of [5, 50]) store.set('a.json', '/n', n, { key: 'num' });
  store.undo();
  assert.equal(store.get('a.json', '/n'), 401);
  store.undo();
  assert.equal(store.get('a.json', '/n'), 1);
  assert.equal(store.canUndo(), false);
});

test('a Image in the first section loads at once; further down it loads lazily (F48)', () => {
  const ids = new Set();
  const image = (src) => ({ ...newWidget('image', ids), src });
  const page = [newSection(ids, [image('media/a.jpg')]), newSection(ids, [image('media/b.jpg')])];
  const html = renderSections(content, { id: 'x' }, 'pages/pag-xpage.json', page);
  const tags = html.match(/<img[^>]*>/g);
  assert.equal(tags.length, 2);
  assert.match(tags[0], /loading="eager"[\s\S]*fetchpriority="high"/);
  assert.match(tags[1], /loading="lazy"/);
});
