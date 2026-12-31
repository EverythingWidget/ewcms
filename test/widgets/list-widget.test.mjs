import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sass from 'sass';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';
import { warnings } from '../helpers/test-layout.mjs';
import { loadContent } from '../../src/cli/content.mjs';
import { buildRoutes } from '../../src/render/content/routes.js';
import { setEditable } from '../../src/render/helpers.js';
import { newWidget, newSection, renderSections } from '../../src/render/layout/index.js';
import { bindingProblems } from '../../src/render/layout/bindings.js';
import { WIDGET_TYPES } from '../../src/widgets/index.js';
import { checkContent } from '../../src/render/check/validate.js';
import { CORE_STRINGS } from '../../src/render/content/strings.js';
import { PRESETS, factsRuns, namesOf } from '../../src/widgets/list/presets.js';
import { nextItemIndex } from '../../src/widgets/list/client.js';

import { countGroups, THIS_LIST } from '../../src/editor/lib/property-groups.js';
import { layoutOptions, layoutParts } from '../../src/editor/lib/widget-layout.js';
import { hideMissing } from '../../src/render/layout/missing.js';
import { onGrid, template } from '../helpers/grid-helper.mjs';
import { SITE_A, withImage } from '../fixtures/index.mjs';

const base = loadContent(SITE_A);
const shown = withImage(base);
const F = 'pages/pag-test.json';
let n = 0;

function list(config = {}, more = {}, content = shown, extraCtx = {}) {
  const { routes } = buildRoutes(content);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = newWidget('list', ids);
  const widget = { ...w, id: `wdg-ls${String(++n).padStart(3, '0')}`, ...more };
  widget.config = { ...w.config, ...config };
  const ctx = { ...content, route: page, routes, curtains: {}, ...extraCtx };
  const [html, seen] = warnings(() => renderSections(ctx, page, F, [newSection(ids, [widget])]));
  const { document } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  return { el: document.querySelector('.wgt--list'), html, seen, widget };
}
const texts = (root, sel) => [...root.querySelectorAll(sel)].map((e) => e.textContent.trim());
const people = base.sources.people;

test('N items: N item roots, each with its own item’s values, in order', () => {
  const { el } = list();
  const items = el.querySelectorAll('[data-list-item]');
  assert.equal(items.length, people.length);
  assert.deepEqual(
    texts(el, '[data-list-item] .li__title'),
    people.map((p) => p.title),
  );
  const hrefs = [...items].map((a) => a.querySelector('.li__link')?.getAttribute('href'));
  assert.equal(new Set(hrefs).size, people.length);
  const one = list({}, { source: { mode: 'item', from: 'people', id: people[1].id } });
  assert.ok(one.el.querySelectorAll('[data-list-item]').length >= 1);
});

test('each preset renders its own shape', () => {
  const shape = (p) => {
    const { el } = list({ template: p });
    return { el, first: el.querySelector('[data-list-item]') };
  };
  assert.deepEqual(
    PRESETS.map((p) => [p.id, p.label]),
    [
      ['preset:card', 'Card'],
      ['preset:plain', 'Plain'],
      ['preset:panel', 'Panel'],
      ['preset:row', 'Row'],
      ['preset:image', 'Image'],
    ],
  );
  const image = shape('preset:image').first;
  assert.equal(image.tagName, 'DIV');
  assert.ok(image.querySelector('.li__image img'));
  assert.equal(image.querySelectorAll('.ts').length, 0);
  const card = shape('preset:card').first;
  assert.equal(card.tagName, 'DIV');
  assert.ok(card.classList.contains('li--link'));
  assert.ok(card.classList.contains('li--card'));
  assert.ok(card.firstElementChild.classList.contains('li__image'));
  assert.equal(card.querySelector('.li__w'), null);
  assert.deepEqual(
    [...card.children].map((c) => [...c.classList].find((n) => /^li__(image|title|facts)$/.test(n))),
    ['li__image', 'li__title', 'li__facts'],
  );
  assert.equal(card.children[1].tagName, 'A');
  assert.ok(card.children[1].classList.contains('li__link'));
  assert.ok(card.querySelector('.li__image img'));
  const p0 = people[0];
  assert.equal(card.querySelector('.li__facts').textContent.trim(), `${p0.role} · ${p0.location}`);
  const plain = shape('preset:plain').first;
  assert.equal(plain.tagName, 'DIV');
  assert.deepEqual(
    [...plain.children].map((c) => [...c.classList].find((n) => /^li__(image|title|body|button)$/.test(n))),
    ['li__image', 'li__title', 'li__body', 'li__button'],
  );
  assert.equal(
    plain.querySelector('a.li__button').getAttribute('href'),
    card.querySelector('.li__link').getAttribute('href'),
  );
  assert.equal(plain.querySelector('.li__body').textContent.trim(), p0.body);
  const panel = shape('preset:panel').first;
  assert.ok(panel.classList.contains('li--panel'));
  assert.equal(panel.querySelector('.li__count').textContent.trim(), String(p0.images.length));
  const row = shape('preset:row').first;
  assert.ok(row.classList.contains('li--row'));
  assert.ok(row.querySelector('.li__image img') && row.querySelector('.li__facts'));
});

test('an empty source: the List’s empty state, not nothing', () => {
  const content = { ...base, sources: { ...base.sources, people: [] } };
  const { el } = list({}, {}, content);
  assert.equal(el.querySelectorAll('[data-list-item]').length, 0);
  assert.equal(el.querySelector('[data-list-empty]').textContent, 'Nothing here yet.');
  const none = list({}, { source: undefined });
  assert.ok(none.el.querySelector('[data-list-empty]'));
});

test('a missing value: Hide leaves its widget out and warns; Show empty keeps it', () => {
  const sources = {
    ...base.sources,
    people: people.map((p, i) => (i === 0 ? { ...p, role: '', location: undefined } : p)),
  };
  const content = { ...base, sources };
  const hide = list({ missing: 'hide' }, {}, content);
  const [first, second] = hide.el.querySelectorAll('[data-list-item]');
  assert.equal(first.querySelector('.li__facts'), null);
  assert.ok(first.querySelector('.li__title'));
  assert.ok(second.querySelector('.li__facts'));
  assert.ok(
    hide.seen.some((w) =>
      /List wdg-ls\d+: 1 of \d+ items have no \{role\}: its widget is hidden there/.test(w),
    ),
    hide.seen.join('\n'),
  );
  const show = list({ missing: 'show' }, {}, content);
  const kept = show.el.querySelector('[data-list-item] .li__facts');
  assert.ok(kept);
  assert.equal(kept.textContent.trim(), '');
  setEditable(true);
  try {
    const ed = list({ missing: 'hide' }, {}, content);
    const dim = ed.el.querySelector('[data-list-item] .li__facts');
    assert.equal(dim.getAttribute('data-no-value'), 'No value for {role}, {location}');
  } finally {
    setEditable(false);
  }
});

test('{items}: the List’s own items, how many, in its item template; not a Button’s', () => {
  const tpl = template({
    name: 'Count',
    widgets: onGrid([
      {
        type: 'text',
        role: 'title',
        body: [{ style: 'label', text: [{ t: 'People ' }, { property: 'items' }] }],
      },
    ]),
  });
  const content = { ...shown, templates: { ...shown.templates, 'tpl-cnt1': tpl } };
  const { el } = list({ template: 'tpl-cnt1' }, {}, content);
  const all = texts(el, '[data-list-item]');
  assert.equal(all.length, people.length);
  assert.ok(
    all.every((x) => x === `People ${people.length}`),
    all.join(),
  );
  const one = list(
    { template: 'tpl-cnt1' },
    { source: { mode: 'item', from: 'people', id: people[0].id } },
    content,
  );
  const n = one.el.querySelectorAll('[data-list-item]').length;
  assert.deepEqual(new Set(texts(one.el, '[data-list-item]')), new Set([`People ${n}`]));
  const page = (widget) => ({
    pages: { 'pag-li01': { id: 'pag-li01', sections: [{ widgets: [widget] }] } },
  });
  const btn = {
    id: 'wdg-li02',
    type: 'button',
    label: [{ t: 'People ' }, { property: 'items' }],
    source: { mode: 'all', from: 'people' },
  };
  assert.match(
    bindingProblems({ ...base, pages: {}, ...page(btn) }, { types: WIDGET_TYPES })[0].message,
    /people has no property "items"/,
  );
});

test('Grid; columns and gap; Row preset defaults to 1 column', () => {
  const grid = list({ arrangement: 'grid', columns: '4', gap: 3 });
  const items = grid.el.querySelector('.list__items');
  assert.ok(items.classList.contains('list__items--grid'));
  assert.equal(items.getAttribute('data-cols'), '4');
  assert.match(items.getAttribute('style'), /--list-gap:3(;|$)/);
  assert.ok(![...grid.el.classList].some((c) => c.startsWith('list--gap')));
  const flush = list({ columns: '4' }).el.querySelector('.list__items');
  assert.doesNotMatch(flush.getAttribute('style'), /--list-gap/);
  const gw = { ...newWidget('list', new Set()), id: 'wdg-gap1' };
  const check = (gap) => WIDGET_TYPES.list.check({ ...gw, config: { ...gw.config, gap } }).join();
  assert.equal(check(0), '');
  assert.equal(check(6), '');
  for (const bad of ['m', 's', 1.5, -1, 25])
    assert.match(check(bad), /config\.gap must be a whole number of cells/, String(bad));
  assert.equal(gw.config.gap, undefined, 'a new List: no gap (0)');
  assert.equal(
    list({ template: 'preset:row', columns: undefined })
      .el.querySelector('.list__items')
      .getAttribute('data-cols'),
    '1',
  );
  assert.equal(PRESETS.find((p) => p.id === 'preset:row').columns, '1');
  assert.equal(PRESETS.find((p) => p.id === 'preset:card').columns, '3');
  const ids = new Set();
  const w = newWidget('list', ids);
  const page = { version: 1, kind: 'page', id: 'pag-li02', sections: [newSection(ids, [w])] };
  assert.deepEqual(checkContent('pages/pag-xpage.json', page), []);
  for (const bad of ['spinner', 'rows']) {
    assert.match(
      checkContent('pages/pag-xpage.json', {
        ...page,
        sections: [newSection(ids, [{ ...w, config: { ...w.config, arrangement: bad } }])],
      }).join('; '),
      /config\.arrangement.*(one of grid|"grid" or "carousel")/,
    );
  }
});

test('the pop-up: Arrangement, Columns, Gap in Layout; Content has Preset and When a value is missing', () => {
  assert.deepEqual(
    layoutOptions('list').map((c) => c.key),
    [
      'arrangement',
      'columns',
      'gap',
      'enlarge',
      'enlargeBackground',
      'counter',
      'thumbnails',
      'arrows',
      'credit',
      'slideRatio',
      'alsoGrid',
      'deepLink',
      'visible',
      'visiblePhone',
    ],
  );
  assert.deepEqual(layoutParts('list'), ['size', 'position', 'link', 'options', 'layer']);
  assert.ok(!layoutParts('button').includes('missing'));
  assert.ok(layoutParts('button').includes('options'));
  const content = WIDGET_TYPES.list.config.filter((c) => c.tab !== 'layout').map((c) => c.key);
  assert.deepEqual(content, ['template']);
  assert.equal(WIDGET_TYPES.list.listLead, true);
  assert.equal(WIDGET_TYPES.list.config.find((c) => c.key === 'arrangement').type, 'seg');
  assert.deepEqual(WIDGET_TYPES.list.config.find((c) => c.key === 'arrangement').options, [
    ['grid', 'Grid'],
    ['carousel', 'Carousel'],
  ]);
  assert.ok(!layoutParts('form').includes('options'));
});

test('one hide rule: the page grid and a List item share it; its hint is strings.js widget.noValue', () => {
  const sources = {
    ...base.sources,
    people: people.map((p, i) => (i === 0 ? { ...p, role: '', location: undefined } : p)),
  };
  const content = { ...base, sources };
  const strings = { widget: { noValue: 'Geen waarde: {names}' } };
  setEditable(true);
  try {
    const ed = list({ missing: 'hide' }, {}, content, { strings });
    const dim = ed.el.querySelector('[data-list-item] .li__facts');
    assert.equal(dim.getAttribute('data-no-value'), 'Geen waarde: {role}, {location}');
    assert.equal(dim.getAttribute('data-missing-tag'), 'Hidden on the page');
    const { routes } = buildRoutes(content);
    const page = routes.find((r) => r.path === '/about/');
    const ids = new Set();
    const btn = {
      ...newWidget('button', ids),
      id: 'wdg-lsb01',
      label: [{ property: 'role' }],
      source: { mode: 'item', from: 'people', id: people[0].id },
    };
    const ctx = { ...content, route: page, routes, curtains: {}, strings };
    const html = renderSections(ctx, page, F, [newSection(ids, [btn])]);
    assert.match(html, /data-widget="wdg-lsb01"[^>]*data-no-value="Geen waarde: \{role\}"/);
    const en = list({ missing: 'hide' }, {}, content);
    assert.equal(
      en.el.querySelector('[data-list-item] .li__facts').getAttribute('data-no-value'),
      'No value for {role}, {location}',
    );
  } finally {
    setEditable(false);
  }
});

test('presets are data: link and imageFirst on the entry decide the item', () => {
  const plain = PRESETS.find((p) => p.id === 'preset:plain');
  const card = PRESETS.find((p) => p.id === 'preset:card');
  assert.equal(plain.link, false);
  assert.equal(card.imageFirst, true);
  try {
    plain.link = true;
    assert.equal(
      list({ template: 'preset:plain' })
        .el.querySelector('[data-list-item]')
        .classList.contains('li--link'),
      true,
    );
    const row = PRESETS.find((p) => p.id === 'preset:row');
    row.imageFirst = false;
    const first = list({ template: 'preset:row' }).el.querySelector('[data-list-item]');
    assert.equal(first.querySelector('.li__text'), null);
    assert.ok(first.firstElementChild.classList.contains('li__image'));
    row.imageFirst = true;
  } finally {
    plain.link = false;
    card.imageFirst = true;
  }
  assert.equal(
    list({ template: 'preset:plain' }).el.querySelector('[data-list-item]').tagName,
    'DIV',
  );
});

test('facts are joined by the separator: a missing first or middle fact leaves no stray " · "', () => {
  const p0 = people[0];
  const facts = (item) => {
    const sources = { ...base.sources, people: [item, ...people.slice(1)] };
    return list({}, {}, { ...base, sources })
      .el.querySelector('[data-list-item] .li__facts')
      ?.textContent.trim();
  };
  assert.equal(facts({ ...p0, role: '' }), p0.location);
  assert.equal(facts({ ...p0, location: null }), p0.role);
  assert.equal(facts(p0), `${p0.role} · ${p0.location}`);
  const empty = (part) => part.property === 'b';
  assert.deepEqual(factsRuns(['a', 'b', 'c'], empty), [
    { property: 'a' },
    { t: ' · ' },
    { property: 'c' },
  ]);
  assert.deepEqual(
    factsRuns(['a', 'b'], () => true),
    [{ property: 'a' }, { property: 'b' }],
  );
});

test('{items} is offered under Count of this List, only on a List', () => {
  assert.equal(THIS_LIST, 'Count of this List');
  const groups = (o) => countGroups(o).map((g) => [g.group, g.options.map((x) => x.value)]);
  assert.deepEqual(groups({ lists: ['people'], listItems: 4, prefix: 'p:' }), [
    [THIS_LIST, ['p:items']],
    ['Count of a source', ['p:people.@count']],
  ]);
  assert.equal(countGroups({ listItems: 1 })[0].options[0].hint, '1 item it shows');
  assert.deepEqual(groups({ lists: ['people'], listItems: null }), [
    ['Count of a source', ['people.@count']],
  ]);
  assert.deepEqual(groups({}), []);
});

test('arrow keys move between items in a multi-column grid', () => {
  assert.equal(nextItemIndex(0, 'ArrowDown', 3, 6), 3);
  assert.equal(nextItemIndex(0, 'ArrowRight', 3, 6), 1);
  assert.equal(nextItemIndex(3, 'ArrowUp', 3, 6), 0);
  assert.equal(nextItemIndex(1, 'ArrowLeft', 3, 6), 0);
  assert.equal(nextItemIndex(2, 'Home', 3, 6), 0);
  assert.equal(nextItemIndex(0, 'End', 3, 6), 5);
  assert.equal(nextItemIndex(0, 'ArrowDown', 1, 4), 1);
  assert.equal(nextItemIndex(3, 'ArrowDown', 1, 4), null);
  assert.equal(nextItemIndex(4, 'ArrowDown', 3, 6), null);
  assert.equal(nextItemIndex(1, 'ArrowUp', 3, 6), null);
});

test('widget-level missing option: a page widget Hide / Show empty; tags in the editor', () => {
  const sources = {
    ...base.sources,
    people: people.map((p, i) => (i === 0 ? { ...p, role: '' } : p)),
  };
  const content = { ...base, sources };
  const { routes } = buildRoutes(content);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const btn = (missing) => ({
    ...newWidget('button', ids),
    id: `wdg-ms${missing || 'def'}`,
    label: [{ property: 'role' }],
    source: { mode: 'item', from: 'people', id: people[0].id },
    config: { ...(missing ? { missing } : {}) },
  });
  assert.ok(hideMissing(undefined) && hideMissing({}) && hideMissing({ missing: 'hide' }));
  assert.equal(hideMissing({ missing: 'show' }), false);
  let html = renderSections({ ...content, route: page, routes, curtains: {} }, page, F, [
    newSection(ids, [btn()]),
  ]);
  assert.ok(!html.includes('wgt--button'), html);
  html = renderSections({ ...content, route: page, routes, curtains: {} }, page, F, [
    newSection(ids, [btn('show')]),
  ]);
  assert.ok(html.includes('wgt--button'), html);
  setEditable(true);
  try {
    const hideHtml = renderSections({ ...content, route: page, routes, curtains: {} }, page, F, [
      newSection(ids, [btn('hide')]),
    ]);
    assert.match(hideHtml, /data-missing-tag="Hidden on the page"/);
    assert.match(hideHtml, /data-no-value="No value for \{role\}"/);
    const showHtml = renderSections({ ...content, route: page, routes, curtains: {} }, page, F, [
      newSection(ids, [btn('show')]),
    ]);
    assert.match(showHtml, /data-missing-tag="Empty on the page"/);
  } finally {
    setEditable(false);
  }
});

test("a List's missing choice: item widgets inherit it unless they set their own", () => {
  const sources = {
    ...base.sources,
    people: people.map((p, i) => (i === 0 ? { ...p, role: '', location: undefined } : p)),
  };
  const content = { ...base, sources };
  const show = list({ missing: 'show' }, {}, content);
  assert.ok(show.el.querySelectorAll('[data-list-item]')[0].querySelector('.li__facts'));
  const hide = list({ missing: 'hide' }, {}, content);
  assert.equal(hide.el.querySelectorAll('[data-list-item]')[0].querySelector('.li__facts'), null);
  setEditable(true);
  try {
    const edHide = list({ missing: 'hide' }, {}, content);
    assert.equal(
      edHide.el
        .querySelectorAll('[data-list-item]')[0]
        .querySelector('.li__facts')
        .getAttribute('data-missing-tag'),
      'Hidden on the page',
    );
    const edShow = list({ missing: 'show' }, {}, content);
    assert.equal(
      edShow.el
        .querySelectorAll('[data-list-item]')[0]
        .querySelector('.li__facts')
        .getAttribute('data-missing-tag'),
      'Empty on the page',
    );
  } finally {
    setEditable(false);
  }
});

const topics = (content = base, items) => ({
  ...content,
  sources: {
    ...content.sources,
    ...(items ? { topics: items } : {}),
  },
});
const topicItems = () => structuredClone(base.sources.topics);

test('Photography panels from the "topics" source: titles, count + unit, own images, own links', () => {
  const { el } = list(
    { template: 'preset:panel', columns: '2' },
    { source: { mode: 'all', from: 'topics' } },
  );
  const items = [...el.querySelectorAll('[data-list-item]')];
  assert.equal(items.length, 2);
  assert.deepEqual(texts(el, '[data-list-item] .li__title'), ['People', 'Places']);
  assert.deepEqual(texts(el, '[data-list-item] .li__count'), ['04 models', '02 places']);
  assert.ok(
    items[0].querySelector('.li__link')?.getAttribute('href')?.includes('people'),
    items[0].outerHTML,
  );
  assert.ok(
    items[1].querySelector('.li__link')?.getAttribute('href')?.includes('places'),
    items[1].outerHTML,
  );
  assert.ok(items[0].querySelector('img, picture'));
  assert.ok(items[1].querySelector('img, picture'));
});

test("order comes from the source: reordering the source's items reorders the List", () => {
  const items = topicItems();
  const order = (list_) =>
    texts(
      list(
        { template: 'preset:panel' },
        { source: { mode: 'all', from: 'topics' } },
        topics(base, list_),
      ).el,
      '[data-list-item] .li__title',
    );
  assert.deepEqual(order(items), ['People', 'Places']);
  assert.deepEqual(order([...items].reverse()), ['Places', 'People']);
});

test('an item link property: used only when the source has no page of its own', () => {
  const content = {
    ...base,
    sources: {
      ...base.sources,
      people: people.map((p) => ({
        ...p,
        image: p.cover,
        link: { href: 'https://example.com/x' },
      })),
    },
    schemas: {
      ...base.schemas,
      people: {
        ...base.schemas.people,
        properties: [
          ...base.schemas.people.properties,
          { key: 'link', type: 'link', label: 'Link' },
        ],
      },
    },
  };
  const { el } = list(
    { template: 'preset:panel' },
    { source: { mode: 'all', from: 'people' } },
    content,
  );
  const hrefs = [...el.querySelectorAll('[data-list-item]')].map((i) =>
    i.querySelector('.li__link')?.getAttribute('href'),
  );
  assert.ok(hrefs.length >= 1);
  for (const h of hrefs) assert.ok(h && !h.includes('example.com'), h);
});

test('a leftover config.custom or config.items is rejected by check', () => {
  const ids = new Set();
  const page = (config) => ({
    version: 1,
    kind: 'page',
    id: 'pag-hand',
    sections: [
      newSection(ids, [
        {
          ...newWidget('list', ids),
          id: 'wdg-hand1',
          source: { mode: 'all', from: 'people' },
          config,
        },
      ]),
    ],
  });
  assert.deepEqual(checkContent('pages/pag-xpage.json', page({ template: 'preset:card' })), []);
  for (const [k, v] of [
    ['custom', true],
    ['items', [{ title: 'A' }]],
  ]) {
    const out = checkContent('pages/pag-xpage.json', page({ [k]: v })).join('; ');
    assert.match(out, new RegExp(`config\\.${k} is no longer used`), out);
  }
});

const shotsSchema = (props) => ({ title: 'name', label: 'Shots', properties: props });
const shotsOf = (props) => ({
  ...base,
  sources: {
    ...base.sources,
    shots: [
      {
        id: 'sec-1',
        title: 'Dune',
        name: 'n1',
        cover: 'people/noor/1.jpg',
        still: 'people/noor/2.jpg',
        images: ['a', 'b'],
      },
      {
        id: 'sec-2',
        title: 'Pier',
        name: 'n2',
        cover: 'people/daan/1.jpg',
        still: 'people/daan/2.jpg',
        images: ['c'],
      },
    ],
  },
  schemas: { ...base.schemas, shots: shotsSchema(props) },
});
const coverOnly = shotsOf([
  { key: 'title', type: 'text' },
  { key: 'name', type: 'text' },
  { key: 'cover', type: 'image', label: 'Cover' },
  { key: 'still', type: 'image' },
  { key: 'images', type: 'images' },
]);
const shots = (config = {}) => ({ source: { mode: 'all', from: 'shots' }, config });
const srcs = (el) =>
  [...el.querySelectorAll('[data-list-item] .li__image img')].map((i) => i.getAttribute('src'));

test('presets: each role the property of its own name, nothing guessed', () => {
  const { el } = list({ template: 'preset:card' }, shots(), coverOnly);
  assert.deepEqual(texts(el, '[data-list-item] .li__title'), ['n1', 'n2']);
  const panel = list({ template: 'preset:panel' }, shots(), coverOnly).el;
  assert.deepEqual(texts(panel, '[data-list-item] .li__count'), ['2', '1']);
});

test('a source whose image is "cover": Card without an image, its items still whole', () => {
  const { el, seen } = list({ template: 'preset:card' }, shots(), coverOnly);
  const items = el.querySelectorAll('[data-list-item]');
  assert.equal(items.length, 2);
  assert.deepEqual(srcs(el), []);
  assert.equal(el.querySelectorAll('[data-list-item] img').length, 0);
  for (const it of items)
    assert.ok(it.querySelector('.li__link')?.getAttribute('href'), it.outerHTML);
  assert.ok(!seen.some((w) => /have no \{/.test(w)), seen.join());
});

test('no property mapping: no hook, a leftover config.properties is ignored', () => {
  assert.equal(WIDGET_TYPES.list.mapping, undefined);
  const plain = list({ template: 'preset:card' }, shots(), coverOnly).html;
  const old = list({ template: 'preset:card', properties: { image: 'still' } }, shots(), coverOnly);
  assert.deepEqual(srcs(old.el), []);
  assert.equal(old.html.replace(/w-ls\d+/g, ''), plain.replace(/w-ls\d+/g, ''));
});

test('no heading, no See all: a leftover heading or config.seeAll renders nothing', () => {
  const old = list({ seeAll: true }, { heading: 'Models' });
  assert.equal(old.el.firstElementChild.className.split(' ')[0], 'list__items');
  assert.doesNotMatch(old.html, /list__head|section__|See all|>Models</);
  assert.equal(WIDGET_TYPES.list.settings, undefined);
  assert.ok(!WIDGET_TYPES.list.config.some((c) => c.key === 'seeAll'));
  const fresh = newWidget('list', new Set());
  assert.equal(fresh.heading, undefined);
  assert.equal(fresh.config.seeAll, undefined);
  assert.equal(CORE_STRINGS.list.seeAll, undefined);
});

test('Title: the declared title property only when its type fits', () => {
  const withName = (type) =>
    shotsOf([
      { key: 'title', type: 'text' },
      { key: 'name', type },
    ]);
  const title = (ctx) => namesOf(ctx, 'shots').title;
  assert.equal(title(withName('text')), 'name');
  assert.equal(title(withName('image')), null);
  const bare = withName('text');
  bare.schemas.shots = { ...bare.schemas.shots, title: undefined };
  assert.equal(title(bare), 'title');
});

test('a joined template line keeps the text typed around its properties (F40: "€")', async () => {
  const { joinedRuns } = await import('../../src/widgets/list/presets.js');
  const runs = [{ t: '\n' }, { property: 'duration' }, { t: ' · €' }, { property: 'price' }];
  const none = () => false;
  assert.deepEqual(joinedRuns(runs, none), [
    { property: 'duration' },
    { t: ' · €' },
    { property: 'price' },
  ]);
  assert.deepEqual(joinedRuns([{ property: 'a' }, { property: 'b' }], none, ' / '), [
    { property: 'a' },
    { t: ' / ' },
    { property: 'b' },
  ]);
  const empty = (p) => p.property === 'duration';
  assert.deepEqual(joinedRuns(runs, empty), [{ property: 'price' }]);
  const three = [{ property: 'a' }, { t: ', ' }, { property: 'b' }, { t: ' €' }, { property: 'c' }];
  assert.deepEqual(
    joinedRuns(three, (p) => p.property === 'b'),
    [{ property: 'a' }, { t: ' €' }, { property: 'c' }],
  );
  assert.deepEqual(
    joinedRuns(three, () => true),
    [{ property: 'a' }, { property: 'b' }, { property: 'c' }],
  );
});

test('a template widget that is off (config.enabled false): not on the public page; the editor: hidden', () => {
  const tpl = template({
    name: 'Off',
    widgets: onGrid([
      { type: 'text', role: 'title', body: [{ style: 'label', text: [{ t: 'Shown' }] }] },
      {
        type: 'text',
        role: 'note',
        body: [{ style: 'label', text: [{ t: 'Switched off' }] }],
        config: { enabled: false },
      },
    ]),
  });
  const content = { ...shown, templates: { ...shown.templates, 'tpl-off1': tpl } };
  const pub = list({ template: 'tpl-off1' }, {}, content);
  assert.match(pub.html, /Shown/);
  assert.doesNotMatch(pub.html, /Switched off/);
  setEditable(true);
  try {
    const ed = list({ template: 'tpl-off1' }, {}, content);
    const off = [...ed.el.querySelectorAll('[hidden]')].filter((e) =>
      e.textContent.includes('Switched off'),
    );
    assert.equal(off.length, people.length);
  } finally {
    setEditable(false);
  }
});

test('desktop columns: 1 to 12 accepted and rendered; 13 rejected', () => {
  const pageWith = (widget) => ({
    version: 1,
    kind: 'page',
    id: 'pag-cols',
    sections: [{ id: 'sec-cols', widgets: [widget] }],
  });
  for (const col of ['1', '6', '7', '12']) {
    const { el, widget } = list({ columns: col });
    assert.deepEqual(checkContent('pages/pag-cols.json', pageWith(widget)), []);
    const grid = el.querySelector('.list__items--grid');
    assert.equal(grid.getAttribute('data-cols'), col);
    assert.match(grid.getAttribute('style'), new RegExp(`--list-cols:${col}`));
  }
  const { widget: bad } = list({ columns: '13' });
  assert.ok(
    checkContent('pages/pag-cols.json', pageWith(bad)).some((m) => /config.columns/.test(m)),
  );
});

test('desktop list grid uses exact column count without a 240px minimum and hides row-start dividers for 7 to 12', () => {
  const css = sass.compile(
    fileURLToPath(new URL('../../src/widgets/list/style.scss', import.meta.url)),
  ).css;
  const gridStart = css.indexOf('.list__items--grid {');
  const gridRule = css.slice(gridStart, css.indexOf('}', gridStart));
  assert.match(
    gridRule,
    /grid-template-columns:\s*repeat\(var\(--list-cols,\s*3\),\s*minmax\(0,\s*1fr\)\)/,
  );
  for (let n = 7; n <= 12; n++) {
    assert.ok(
      css.includes(`.list__items--grid[data-cols="${n}"] > .li--border-between:nth-child(${n}n+1)::before`) ||
        css.includes(`.list__items--grid[data-cols='${n}'] > .li--border-between:nth-child(${n}n + 1)::before`) ||
        css.includes(`.list__items--grid[data-cols="${n}"] > .li--border-between:nth-child(${n}n + 1)::before`),
      `expected divider hide rule for data-cols=${n}`,
    );
  }
});

test('rendered grid marks 1 phone column by default and 2 when phoneColumns is 2', () => {
  const def = list().el.querySelector('.list__items--grid');
  assert.equal(def.getAttribute('data-phone-cols'), '1');
  const two = list({ phoneColumns: '2' }).el.querySelector('.list__items--grid');
  assert.equal(two.getAttribute('data-phone-cols'), '2');
});

const listCss = () =>
  sass.compile(fileURLToPath(new URL('../../src/widgets/list/style.scss', import.meta.url))).css;

function betweenCss(css) {
  const start = css.indexOf('.li--border-between');
  const end = css.indexOf('.li--over-bottom');
  assert.ok(start >= 0 && end > start, 'expected between border rules');
  return css.slice(start, end);
}

function mediaBlock(css, query) {
  const start = css.indexOf(`@media ${query}`);
  assert.ok(start >= 0, `expected @media ${query}`);
  const open = css.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  return '';
}

function ruleBody(block, selector) {
  const start = block.indexOf(`${selector} {`);
  assert.ok(start >= 0, `expected ${selector}`);
  return block.slice(start, block.indexOf('}', start));
}

test('compiled CSS: one-column grids on phone, tablet and desktop draw a horizontal divider above each item after the first', () => {
  const css = betweenCss(listCss());
  const horizontal = [
    [mediaBlock(css, '(width > 900px)'), '.list__items--grid[data-cols="1"] > .li--border-between'],
    [
      mediaBlock(css, '(760px < width <= 900px)'),
      '.list__items--grid[data-cols="1"] > .li--border-between',
    ],
    [
      mediaBlock(css, '(width <= 760px)'),
      '.list__items--grid[data-phone-cols="1"] > .li--border-between',
    ],
  ];
  for (const [block, sel] of horizontal) {
    const line = ruleBody(block, `${sel}::before`);
    assert.match(
      line,
      /inset:\s*calc\(var\(--list-gap-px,\s*0px\)\s*\/\s*-2\s*-\s*var\(--item-border-w,\s*1px\)\s*\/\s*2\)\s+0\s+auto/,
    );
    assert.match(line, /height:\s*var\(--item-border-w,\s*1px\)/);
    assert.match(ruleBody(block, `${sel}:first-child::before`), /display:\s*none/);
  }
});

test('compiled CSS: multi-column desktop and tablet grids keep vertical dividers and hide them at the start of each row', () => {
  const css = betweenCss(listCss());
  const vertical = ruleBody(css, '.list__items--grid > .li--border-between::before');
  assert.match(vertical, /top:\s*0/);
  assert.match(vertical, /bottom:\s*0/);
  assert.match(
    vertical,
    /left:\s*calc\(var\(--list-gap-px,\s*0px\)\s*\/\s*-2\s*-\s*var\(--item-border-w,\s*1px\)\s*\/\s*2\)/,
  );
  assert.match(vertical, /width:\s*var\(--item-border-w,\s*1px\)/);
  const desktop = mediaBlock(css, '(width > 900px)');
  const desktopHide = desktop.slice(
    desktop.indexOf('.list__items--grid[data-cols="2"] > .li--border-between:nth-child(2n+1)::before'),
  );
  assert.match(desktopHide, /display:\s*none/);
  const tablet = mediaBlock(css, '(760px < width <= 900px)');
  assert.match(
    ruleBody(
      tablet,
      '.list__items--grid:not([data-cols="1"]) > .li--border-between:nth-child(2n+1)::before',
    ),
    /display:\s*none/,
  );
});
