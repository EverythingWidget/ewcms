import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paramPage } from '../scripts/test-layout.mjs';
import {
  defaultProperty,
  defaultWhere,
  hasProperty,
  matches,
  query,
  ruleOf,
  unmatched,
  valueOf,
} from '../src/render/query.js';
import { widgetItems, mainAt, mainProblem, sourceOf } from '../src/render/layout/source.js';
import { buildRoutes } from '../src/render/routes.js';
import { contentFromFiles } from '../src/render/files.js';
import { routed } from './helpers/routed.mjs';
import { checkContent } from '../src/render/validate.js';
import { itemHref } from '../src/render/helpers.js';

const schema = {
  version: 1,
  title: 'name',
  properties: [
    { key: 'name', type: 'text' },
    { key: 'person', type: 'text' },
    { key: 'year', type: 'text' },
  ],
};
const shoots = [
  { id: 'sec-1', name: 'Dunes', person: 'noor', year: 2024 },
  { id: 'sec-2', name: 'Forest Walk', person: 'Noor', year: '2024' },
  { id: 'sec-3', name: 'City', person: 'itm-daan', year: '2025' },
  { id: 'sec-4', name: 'Odd', year: '2023' },
];
const and = (...rules) => ({ op: 'and', rules });
const names = (list) => list.map((s) => s.id);

test('query: a property as a URL part, slug the item’s slug', () => {
  assert.equal(valueOf(shoots[1], 'slug', schema), 'forest-walk');
  assert.equal(valueOf(shoots[1], 'person', schema), 'noor'); // slugified
  assert.equal(valueOf(shoots[0], 'year', schema), '2024'); // numbers too
  assert.equal(valueOf(shoots[3], 'person', schema), '');
  assert.ok(
    hasProperty(schema, 'slug') && hasProperty(schema, 'year') && !hasProperty(schema, 'when'),
  );
  // the default: the property of the same name, else slug
  assert.equal(defaultProperty('year', schema), 'year');
  assert.equal(defaultProperty('model', schema), 'slug');
  assert.deepEqual(
    defaultWhere(['person', 'slug'], schema),
    and({ param: 'person', property: 'person' }, { param: 'slug', property: 'slug' }),
  );
});

test('query: every rule must match; a param without a rule (Any) doesn’t filter', () => {
  const where = and({ param: 'person', property: 'person' }, { param: 'year', property: 'year' });
  assert.deepEqual(names(query(shoots, where, { person: 'noor', year: '2024' }, { schema })), [
    'sec-1',
    'sec-2',
  ]);
  assert.deepEqual(names(query(shoots, where, { person: 'noor', year: '2025' }, { schema })), []);
  // [year] on Any
  const any = and({ param: 'person', property: 'person' });
  assert.deepEqual(names(query(shoots, any, { person: 'noor', year: '1999' }, { schema })), [
    'sec-1',
    'sec-2',
  ]);
  assert.equal(ruleOf(any, 'year'), undefined);
  // no rules, no where: every item, in order
  assert.deepEqual(names(query(shoots, and(), {}, { schema })), names(shoots));
  assert.deepEqual(names(query(shoots, undefined, {}, { schema })), names(shoots));
  // a rule for a param the page doesn't have: nothing to match
  assert.deepEqual(names(query(shoots, where, {}, { schema })), names(shoots));
  assert.deepEqual(query('nope', where, {}), []);
});

test('query: a property holding the id of the param’s item matches (refs); groups nest', () => {
  const where = and({ param: 'person', property: 'person' });
  assert.deepEqual(names(query(shoots, where, { person: 'daan' }, { schema })), []);
  assert.deepEqual(
    names(query(shoots, where, { person: 'daan' }, { schema, refs: { person: 'itm-daan' } })),
    ['sec-3'],
  );
  // groups: room for more kinds of rules
  const or = {
    op: 'or',
    rules: [and({ param: 'year', property: 'year' }), { param: 'person', property: 'person' }],
  };
  assert.deepEqual(names(query(shoots, or, { year: '2023', person: 'noor' }, { schema })), [
    'sec-1',
    'sec-2',
    'sec-4',
  ]);
  assert.equal(matches(shoots[0], and({ param: 'x' }), { x: 'a' }), false); // a broken rule
});

test('unmatched: Any and a missing property, per param, in address order', () => {
  const where = and({ param: 'year', property: 'when' });
  assert.deepEqual(unmatched(where, ['person', 'year'], schema), [
    { param: 'person', problem: 'any' },
    { param: 'year', problem: 'missing', property: 'when' },
  ]);
  assert.deepEqual(
    unmatched(defaultWhere(['person', 'year'], schema), ['person', 'year'], schema),
    [],
  );
});

/** People and shoots, a [person] and a [person]/[year] page. */
const site = (inner = {}, files = {}) =>
  contentFromFiles({
    ...routed({
      people: { title: 'People' },
      'people/[person]': paramPage('people/[person]', 'people'),
      'people/[person]/[year]': paramPage(
        'people/[person]/[year]',
        'shoots',
        { person: 'person', year: 'year' },
        inner,
      ),
    }),
    'site.json': { name: 'S', title: 'S' },
    'sources/people.json': {
      version: 1,
      items: [
        { id: 'itm-noor', slug: 'noor', name: 'Noor' },
        { id: 'itm-daan', slug: 'daan', name: 'Daan' },
        { id: 'itm-mila', slug: 'mila', name: 'Mila' },
      ],
    },
    'sources/shoots.json': { version: 1, items: shoots },
    'sources/shoots.schema.json': schema,
    ...files,
  });
const years = (c) =>
  buildRoutes(c)
    .routes.filter((r) => r.id === 'people/[person]/[year]')
    .map((r) => [r.path, r.count, r.album?.id]);

test('main widget: a page per value of its own param among the items the outer params match', () => {
  assert.deepEqual(years(site()), [
    ['/people/noor/2024/', 2, 'sec-1'], // two shoots, one page: its item the first
    ['/people/daan/2025/', 1, 'sec-3'], // by id reference
  ]); // mila: no shoots, no pages; s-4 names no person
  assert.equal(mainProblem(site(), 'people/[person]/[year]'), null);
  // a link to the second item of a page goes to that page
  const c = site();
  const ctx = { ...c, routes: buildRoutes(c).routes };
  assert.equal(itemHref(ctx, 'shoots', shoots[1]), '/people/noor/2024/');
  assert.equal(mainAt(site().pages['people/[person]']).widget.id, 'wdg-main');
});

test('main widget: a list widget decides too (a page exists if at least one item matches)', () => {
  const c = site({
    sections: [
      {
        id: 'sec-main',
        widgets: [
          {
            id: 'wdg-main',
            type: 'list',
            source: {
              mode: 'url',
              from: 'shoots',
              where: and(
                { param: 'person', property: 'person' },
                { param: 'year', property: 'year' },
              ),
            },
          },
        ],
      },
    ],
  });
  assert.deepEqual(
    years(c).map(([p, n]) => [p, n]),
    [
      ['/people/noor/2024/', 2],
      ['/people/daan/2025/', 1],
    ],
  );
  // what it shows on its page: every matching item
  const route = buildRoutes(c).routes.find((r) => r.path === '/people/noor/2024/');
  const widget = c.pages['people/[person]/[year]'].sections[0].widgets[0];
  assert.deepEqual(names(widgetItems(c, route, widget).items), ['sec-1', 'sec-2']);
});

test('main widget: none, not From URL, Any or a missing property: no pages, says why', () => {
  const kind = (c) => mainProblem(c, 'people/[person]/[year]')?.kind;
  const at = (c) => c.pages['people/[person]/[year]'];
  const none = site({ main: undefined });
  assert.equal(kind(none), 'none');
  assert.deepEqual(years(none), []);
  const item = site();
  at(item).sections[0].widgets[0].source = { mode: 'item', from: 'shoots', id: 'itm-xxxx' };
  assert.equal(kind(item), 'mode');
  const any = site();
  at(any).sections[0].widgets[0].source.where.rules.pop();
  assert.deepEqual(mainProblem(any, 'people/[person]/[year]'), {
    kind: 'any',
    message: 'No pages are built: [year] needs a property to match',
    param: 'year',
    problem: 'any',
  });
  assert.deepEqual(years(any), []);
  const missing = site();
  at(missing).sections[0].widgets[0].source.where.rules[0].property = 'model';
  assert.equal(
    mainProblem(missing, 'people/[person]/[year]').message,
    'No pages are built: [person] matches no property',
  );
  assert.deepEqual(years(missing), []);
  // it still saves: a page whose main widget can't decide is valid content
  assert.deepEqual(
    checkContent('pages/pag-lepersonyear.json', {
      version: 1,
      kind: 'page',
      id: 'pag-t200',
      ...at(missing),
    }).filter((p) => !/id/.test(p)),
    [],
  );
});

test('source shapes: modes per widget kind, where rules', () => {
  const page = (source, type = 'text') => ({
    version: 1,
    kind: 'page',
    id: 'pag-t201',
    sections: [{ id: 'sec-t201', widgets: [{ id: 'wdg-t201', type, source }] }],
  });
  const F = 'pages/pag-peopleperson.json';
  const check = (...a) => checkContent(F, page(...a));
  assert.deepEqual(check({ mode: 'item', from: 'people', id: 'itm-3pdk' }), []);
  assert.deepEqual(check({ mode: 'url', from: 'people', where: and() }), []);
  assert.deepEqual(check({ mode: 'all', from: 'people' }, 'list'), []);
  assert.match(check({ mode: 'all', from: 'people' }).join(), /for list widgets/);
  assert.match(check({ mode: 'item', from: 'people', id: 'itm-3pdk' }, 'list').join(), /a list/);
  assert.match(check({ mode: 'nope', from: 'people' }).join(), /"source" must be/);
  const twice = and({ param: 'person', property: 'slug' }, { param: 'person', property: 'name' });
  assert.match(check({ mode: 'url', from: 'people', where: twice }).join(), /one rule per param/);
  assert.match(
    check({ mode: 'url', from: 'people', where: { op: 'or', rules: [] } }).join(),
    /"source.where" must be/,
  );
  assert.equal(sourceOf({ source: { mode: 'url' } }), null); // no from: None
});
