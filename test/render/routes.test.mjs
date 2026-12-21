import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paramPage } from '../helpers/test-layout.mjs';
import { buildRoutes, pathOfId, sitemapXml } from '../../src/render/content/routes.js';
import { contentFromFiles, isContentFile, pageFile, pageIdOf } from '../../src/render/content/files.js';
import { checkContent } from '../../src/render/check/validate.js';
import { routed } from '../helpers/routed.mjs';
import { itemHref, slugify } from '../../src/render/helpers.js';

const site = { name: 'Site', title: 'Site home', description: 'd' };
const content = (files) => contentFromFiles(routed({ 'site.json': site, ...files }));
const paths = (c) => buildRoutes(c).routes.map((r) => r.path);

test('folders mirror URLs, in tree order', () => {
  const c = content({
    home: {},
    404: {},
    people: { title: 'People' },
    'people/whatever': {},
    'people/whatever/deep': {},
    about: {},
  });
  assert.deepEqual(paths(c), [
    '/',
    '/about/',
    '/people/',
    '/people/whatever/',
    '/people/whatever/deep/',
    '/404/',
  ]);
  const r = buildRoutes(c).routes;
  assert.equal(r.find((x) => x.path === '/404/').out, '404.html');
  assert.doesNotMatch(sitemapXml(r, ''), /404/);
  assert.equal(r.find((x) => x.path === '/about/').page, 'about');
  assert.equal(r.find((x) => x.path === '/people/').page, 'page');
  assert.equal(r.find((x) => x.path === '/people/whatever/').page, 'page');
  assert.equal(r.find((x) => x.path === '/people/whatever/').title, 'Whatever | Site');
});

test('[param] template: a page per item, at its id', () => {
  const c = content({
    people: {},
    'people/[person]': paramPage('people/[person]', 'people'),
    'sources/people.json': {
      version: 1,
      kind: 'page',
      id: 'pag-t029',

      items: [
        { id: 'noor', name: 'Noor' },
        { id: 'daan-okafor', name: 'Daan Ökafor' },
      ],
    },
  });
  const r = buildRoutes(c).routes;
  assert.deepEqual(
    r.map((x) => x.path),
    ['/people/', '/people/noor/', '/people/daan-okafor/'],
  );
  const noor = r[1];
  assert.equal(noor.page, 'album');
  assert.equal(noor.template, pageFile('people/[person]', c));
  assert.equal(noor.section, 'People');
  assert.ok(!('nextPath' in noor));
  assert.equal(noor.title, 'Noor | People | Site');
  assert.equal(
    itemHref({ ...c, routes: r }, 'people', c.sources.people[1]),
    '/people/daan-okafor/',
  );
});

test('a fixed page beats the template for the same url', () => {
  const c = content({
    'people/[person]': paramPage('people/[person]', 'people'),
    'people/noor': { title: 'Mine' },
    'sources/people.json': {
      version: 1,
      kind: 'page',
      id: 'pag-t030',

      items: [
        { id: 'noor', name: 'Noor' },
        { id: 'daan', name: 'Daan' },
      ],
    },
  });
  const r = buildRoutes(c).routes;
  assert.deepEqual(
    r.map((x) => [x.path, x.page]),
    [
      ['/people/noor/', 'page'],
      ['/people/daan/', 'album'],
    ],
  );
  assert.equal(r[1].path, '/people/daan/');
});

test('missing, invalid and duplicate ids warn and get no page', () => {
  const c = content({
    'people/[person]': paramPage('people/[person]', 'people'),
    'places/[place]': paramPage('places/[place]', 'nope'),
    'sources/people.json': {
      version: 1,
      kind: 'page',
      id: 'pag-t031',

      items: [{ id: 'a' }, { id: 'a' }, {}, { id: 'Not Valid' }],
    },
  });
  const { routes, warnings } = buildRoutes(c);
  assert.deepEqual(
    routes.map((x) => x.path),
    ['/people/a/'],
  );
  assert.equal(warnings.length, 4);
  assert.match(warnings.join('\n'), /duplicate id "a"/);
  assert.match(warnings.join('\n'), /has no id/);
  assert.match(warnings.join('\n'), /"Not Valid" is not a valid URL part/);
  assert.match(warnings.join('\n'), /No pages are built: the route’s source is missing/);
});

test('content file names', () => {
  assert.ok(isContentFile('pages/pag-k3x9.json'));
  assert.ok(!isContentFile('pages/a/b/index.json'));
  assert.ok(!isContentFile('pages/about.json'));
  assert.ok(!isContentFile('sources/a/b.json'));
  assert.ok(!isContentFile('pages/a/../b.json'));
  const files = routed({ home: {}, people: {}, 'people/[person]': {}, 'a/b': {} });
  for (const id of ['home', 'people', 'people/[person]', 'a/b'])
    assert.equal(pageIdOf(pageFile(id, files), files), id);
  assert.equal(slugify('  Kasteel de Haar! '), 'kasteel-de-haar');
});

test('placeholder items: noindex, so not in the sitemap', () => {
  const c = content({
    people: {},
    'people/[person]': paramPage('people/[person]', 'people'),
    'sources/people.json': {
      version: 1,
      kind: 'page',
      id: 'pag-t032',

      items: [
        { id: 'real', name: 'Real' },
        { id: 'stock', name: 'Stock', placeholder: true },
      ],
    },
  });
  const r = buildRoutes(c).routes;
  assert.equal(r.find((x) => x.path === '/people/real/').noindex, false);
  assert.equal(r.find((x) => x.path === '/people/stock/').noindex, true);
  const xml = sitemapXml(r, 'https://example.com');
  assert.match(xml, /<loc>https:\/\/example\.com\/people\/real\/<\/loc>/);
  assert.doesNotMatch(xml, /stock/);
});

test('an item without an id says so', () => {
  const c = content({
    'people/[person]': paramPage('people/[person]', 'people'),
    'sources/people.json': { version: 1, items: [{ name: '??? //' }, {}] },
  });
  assert.deepEqual(buildRoutes(c).warnings, [
    'sources/people.json item 1 (??? //) has no id: no page',
    'sources/people.json item 2 has no id: no page',
  ]);
});

const nested = (extra = {}) =>
  content({
    people: { title: 'People' },
    'people/[person]': paramPage('people/[person]', 'people'),
    'people/[person]/[year]': paramPage('people/[person]/[year]', 'shoots', {
      person: 'person',
      year: 'year',
    }),
    'sources/people.json': {
      version: 1,
      items: [
        { id: 'noor', name: 'Noor' },
        { id: 'daan', name: 'Daan' },
      ],
    },
    'sources/shoots.json': {
      version: 1,
      items: [
        { id: 'sec-1', name: 'Dunes', person: 'noor', year: '2024' },
        { id: 'sec-2', name: 'Forest', person: 'noor', year: '2024' },
        { id: 'sec-3', name: 'City', person: 'daan', year: '2025' },
        { id: 'sec-4', name: 'Odd', person: 'no-match', year: '2023' },
      ],
    },
    'sources/shoots.schema.json': {
      version: 1,
      properties: [
        { key: 'name', type: 'text' },
        { key: 'person', type: 'text' },
        { key: 'year', type: 'text' },
      ],
    },
    ...extra,
  });

test('nested [param] folders: a page per outer page and matching item, named params', () => {
  const { routes, warnings } = buildRoutes(nested());
  assert.deepEqual(warnings, []);
  assert.deepEqual(
    routes.map((r) => [r.id, r.path]),
    [
      ['people', '/people/'],
      ['people/[person]', '/people/noor/'],
      ['people/[person]', '/people/daan/'],
      ['people/[person]/[year]', '/people/noor/2024/'],
      ['people/[person]/[year]', '/people/daan/2025/'],
    ],
  );
  const year = routes.find((r) => r.path === '/people/noor/2024/');
  assert.deepEqual(year.params, { person: 'noor', year: '2024' });
  assert.equal(year.album.id, 'sec-1');
  assert.equal(year.parent, '/people/noor/');
  assert.equal(year.section, 'Noor');
  assert.equal(year.template, pageFile('people/[person]/[year]', nested()));
  assert.equal(pathOfId('people/[person]/[year]'), '/people/[person]/[year]/');
  assert.equal(pathOfId('people/[person]'), '/people/[person]/');
});

test('nested [param] folders: a fixed page wins, and gets no pages under it', () => {
  const r = buildRoutes(nested({ 'people/daan': { title: 'Mine' } })).routes;
  assert.deepEqual(
    r.filter((x) => x.id === 'people/[person]/[year]').map((x) => x.path),
    ['/people/noor/2024/'],
  );
});

test('nested [param] folders: Any or a missing property on the main widget builds no pages', () => {
  const inner = (rules) => {
    const p = paramPage('people/[person]/[year]', 'shoots');
    p.sections[0].widgets[0].source.where.rules = rules;
    return { 'people/[person]/[year]': p };
  };
  const years = (c) => c.routes.filter((x) => x.id === 'people/[person]/[year]');
  const any = buildRoutes(nested(inner([{ param: 'year', property: 'year' }])));
  assert.deepEqual(years(any), []);
  assert.match(any.warnings.join('\n'), /No pages are built: \[person\] needs a property to match/);
  const missing = buildRoutes(
    nested(
      inner([
        { param: 'person', property: 'person' },
        { param: 'year', property: 'when' },
      ]),
    ),
  );
  assert.deepEqual(years(missing), []);
  assert.match(missing.warnings.join('\n'), /\[year\] matches no property/);
  const ed = buildRoutes(
    nested(
      inner([
        { param: 'person', property: 'person' },
        { param: 'year', property: 'when' },
      ]),
    ),
    { unbuilt: true },
  );
  const shown = years(ed);
  assert.ok(shown.length && shown.every((x) => x.unbuilt && x.noindex));
  assert.deepEqual(
    shown.map((x) => [x.path, x.album?.id]),
    [
      ['/people/noor/[year]/', 'sec-1'],
      ['/people/daan/[year]/', 'sec-3'],
    ],
  );
  const none = nested();
  delete none.pages['people/[person]/[year]'].main;
  assert.deepEqual(years(buildRoutes(none)), []);
  const [pattern] = years(buildRoutes(none, { unbuilt: true }));
  assert.equal(pattern.path, '/people/[person]/[year]/');
  assert.equal(pattern.album, null);
  assert.match(buildRoutes(none).warnings.join('\n'), /pick the main widget/);
});

test('nested [param] folders: a fixed sub-page builds per item; itemHref still goes to the item page', () => {
  const c = nested({ 'people/[person]/extra': {} });
  const { routes, warnings } = buildRoutes(c);
  assert.deepEqual(warnings, []);
  assert.deepEqual(
    routes.filter((r) => r.id === 'people/[person]/extra').map((r) => r.path),
    ['/people/noor/extra/', '/people/daan/extra/'],
  );
  const ctx = { ...c, routes };
  assert.equal(itemHref(ctx, 'people', c.sources.people[1]), '/people/daan/');
  assert.equal(itemHref(ctx, 'shoots', c.sources.shoots[0]), '/people/noor/2024/');
  const table = (path) => ({ version: 1, routes: { [path]: { page: 'pag-t001', source: 's' } } });
  assert.match(checkContent('routes.json', table('/[a]/[b]/')).join(), /root/);
  assert.deepEqual(checkContent('routes.json', table('/a/[b]/[c]/')), []);
});
