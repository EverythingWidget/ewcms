import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pagesOp as realPagesOp } from '../src/editor/server/editor-server.mjs';
import { bySlug } from './helpers/page-ids.mjs';
import { readContentDir } from '../src/cli/content.mjs';
import { getRoutes } from '../src/render/routes.js';
import { contentFromFiles, isPattern, isRootFile, pageFile } from '../src/render/files.js';
import {
  buildRedirects,
  itemMoves,
  moveLinks,
  moveRedirects,
  pruneRedirects,
  redirectsText,
  sitePaths,
} from '../src/render/redirects.js';
import { checkContent } from '../src/render/validate.js';
import { read, paramPage } from '../scripts/test-layout.mjs';
import { tempDir } from './helpers/temp-dir.mjs';
import { routed } from './helpers/routed.mjs';

const pagesOp = bySlug(realPagesOp);

/** content/ in a temp dir: home, 404, people (+ [param] and team), about, a menu and redirects. */
function site(redirects = [], pages = {}, files = {}) {
  const root = tempDir('redirects-');
  const put = (f, data) => {
    const file = path.join(root, isRootFile(f) ? 'content' : 'content/en', f);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data));
  };
  const all = routed(
    {
      home: page('pag-home', {
        type: 'button',
        label: 'Team',
        config: { link: { href: '/people/team/#join' } },
      }),
      404: { version: 1, kind: 'page', id: 'pag-t404' },
      about: page('pag-abou', {
        type: 'button',
        label: 'x',
        config: { link: { href: '/peoples/' } },
      }),
      people: { version: 1, kind: 'page', id: 'pag-peop' },
      'people/[person]': {
        version: 1,
        kind: 'page',
        id: 'pag-pslg',
        ...paramPage('people/[person]', 'people'),
      },
      'people/team': { version: 1, kind: 'page', id: 'pag-team' },
      ...pages,
    },
    {
      'site.json': { version: 1, name: 'Test', url: 'https://test.example' },
      'header.json': {
        version: 1,
        header: [
          { label: 'People', page: 'pag-peop', children: [{ label: 'Team', page: 'pag-team' }] },
          { label: 'About', page: 'pag-abou' },
          { label: 'Noor', item: { source: 'people', id: 'itm-noor' } },
        ],
      },
      'sources/people.json': {
        version: 1,
        items: [
          { id: 'itm-noor', slug: 'noor', name: 'Noor' },
          { id: 'itm-daan', name: 'Daan' },
        ],
      },
      ...files,
    },
    redirects,
  );
  for (const [f, data] of Object.entries(all)) put(f, data);
  return root;
}
/** The page file at that page key (its address) now. */
const pageAt = (root, key) => read(root, pageFile(key, readContentDir(root)));
/** A page with one section holding `widget`. */
function page(id, widget) {
  const layout = { base: { col: 1, span: 24, row: 1 } };
  return {
    version: 1,
    kind: 'page',
    id,

    sections: [{ id: 'sec-aaaa', widgets: [{ id: 'wdg-aaaa', layout, ...widget }] }],
  };
}

test('a new slug: its old path redirects, links follow; pages whose slugs start with it stay', () => {
  const root = site();
  const r = pagesOp(root, { op: 'slug', id: 'people/team', slug: 'crew' });
  assert.equal(r.status, 200, r.body.error);
  assert.deepEqual(read(root, 'routes.json').redirects, [{ from: '/people/team/', to: '/crew/' }]);
  // links by id (the menus) need nothing; an href path follows
  const nav = read(root, 'header.json');
  assert.equal(nav.header[0].page, 'pag-peop');
  assert.equal(pageAt(root, 'home').sections[0].widgets[0].config.link.href, '/crew/#join');
  assert.equal(pageAt(root, 'about').sections[0].widgets[0].config.link.href, '/peoples/'); // not a match
  assert.equal(r.body.links, 1);
  assert.deepEqual(r.body.changed.sort(), ['pages/pag-home.json', 'routes.json']);
  // people's own slug: the pages under its URL keep theirs
  assert.equal(pagesOp(root, { op: 'slug', id: 'people', slug: 'models' }).status, 200);
  assert.ok(sitePaths(readContentDir(root)).has('/people/[person]/'));
});

test('chain collapse, self-loops and a redirect from a page again', () => {
  const root = site([
    { from: '/team/', to: '/people/team/', status: 302 },
    { from: '/crew/', to: '/elsewhere/' },
  ]);
  const first = pagesOp(root, { op: 'slug', id: 'people/team', slug: 'crew' });
  assert.deepEqual(first.body.pruned, [{ from: '/crew/', to: '/elsewhere/' }]); // a page now
  const list = read(root, 'routes.json').redirects;
  assert.deepEqual(list[0], { from: '/team/', to: '/crew/', status: 302 }); // no chain
  // back again: /people/team/ -> /crew/ -> /people/team/ would loop: those go
  const r = pagesOp(root, { op: 'slug', id: 'crew', slug: 'people/team' });
  assert.deepEqual(r.body.pruned, []);
  assert.deepEqual(read(root, 'routes.json').redirects, [
    { from: '/team/', to: '/people/team/', status: 302 },
    { from: '/crew/', to: '/people/team/' },
  ]);
  // a new page where a redirect was: the redirect goes
  const add = pagesOp(root, { op: 'add', slug: 'team' });
  assert.deepEqual(
    add.body.pruned.map((p) => p.from),
    ['/team/'],
  );
});

test('delete: to home, to a chosen page, or gone (the default)', () => {
  let root = site([{ from: '/crew/', to: '/people/team/' }]);
  let r = pagesOp(root, { op: 'delete', id: 'people/team', redirect: '/' });
  assert.equal(r.status, 200, r.body.error);
  assert.deepEqual(read(root, 'routes.json').redirects, [
    { from: '/crew/', to: '/' },
    { from: '/people/team/', to: '/' },
  ]);
  // links to it go to the target (a page link: the target's id), without the #hash
  assert.equal(pageAt(root, 'home').sections[0].widgets[0].config.link.href, '/');
  assert.equal(read(root, 'header.json').header[0].children[0].page, 'pag-home');

  root = site();
  r = pagesOp(root, { op: 'delete', id: 'people/[person]', redirect: '/about/' });
  assert.deepEqual(r.body.removed, ['pages/pag-pslg.json']);
  assert.deepEqual(read(root, 'routes.json').redirects, [
    { from: '/people/[person]/', to: '/about/' },
  ]);
  // an item link of a deleted [param] page: broken (the build warns), not rewritten
  assert.deepEqual(read(root, 'header.json').header[2].item, {
    source: 'people',
    id: 'itm-noor',
  });
  assert.equal(r.body.broken, 1);
  assert.equal(pagesOp(site(), { op: 'delete', id: 'people', redirect: '/people/' }).status, 400);
  assert.equal(pagesOp(site(), { op: 'delete', id: 'about', redirect: '/nope/' }).status, 400);

  root = site([{ from: '/crew/', to: '/people/' }]);
  r = pagesOp(root, { op: 'delete', id: 'people', redirect: null });
  assert.deepEqual(read(root, 'routes.json').redirects, []); // gone: no redirect to it either
  // links to it stay (the build's link check finds them); its menu item went (header.json)
  assert.equal(JSON.stringify(read(root, 'header.json')).includes('pag-peop'), false);
  assert.equal(r.body.links, 0);
});

test('an item slug change: its page redirects; links by id need nothing', () => {
  const root = site();
  const before = Object.fromEntries(
    ['site.json', 'header.json', 'routes.json', 'pages/pag-pslg.json', 'sources/people.json'].map(
      (f) => [f, read(root, f)],
    ),
  );
  const after = structuredClone(before);
  after['sources/people.json'].items[0].slug = 'noor-v';
  after['sources/people.json'].items[1].name = 'Daan O'; // slug from the name: daan -> daan-o
  const moves = itemMoves(before, after);
  assert.deepEqual(
    [...moves],
    [
      ['/people/noor/', '/people/noor-v/'],
      ['/people/daan/', '/people/daan-o/'],
    ],
  );
  assert.deepEqual(moveLinks(after, moves).edits, []); // the menu links the item by its id
  const { list } = moveRedirects([], moves);
  assert.deepEqual(pruneRedirects(list, sitePaths(after)).list, [
    { from: '/people/noor/', to: '/people/noor-v/' },
    { from: '/people/daan/', to: '/people/daan-o/' },
  ]);
});

test('_redirects: one line per path, with and without its slash; build warnings', () => {
  const list = [
    { from: '/old/', to: '/new/' },
    { from: '/p/[person]/', to: '/people/[person]/', status: 302 },
    { from: '/x.html', to: 'https://example.com' },
  ];
  assert.equal(
    redirectsText(list),
    [
      '/old/ /new/ 301',
      '/old /new/ 301',
      '/p/:person/ /people/:person/ 302',
      '/p/:person /people/:person/ 302',
      '/x.html https://example.com 301',
    ].join('\n'),
  );
  const paths = new Set(['/', '/new/', '/people/[person]/', '/about/']);
  const out = buildRedirects(
    [...list, { from: '/about/', to: '/' }, { from: '/a/', to: '/b/' }],
    paths,
  );
  assert.equal(out.list.length, 4);
  assert.deepEqual(out.warnings, [
    '/about/ is a page: its redirect is left out (remove it in Site settings > Redirects)',
    '/a/ -> /b/: there is no page /b/',
  ]);
});

test('validation: redirects in routes.json', () => {
  const R = 'routes.json';
  const routes = { '/': 'pag-home' };
  assert.deepEqual(checkContent(R, { version: 1, routes, redirects: [] }), []);
  assert.deepEqual(checkContent(R, { version: 1, routes, redirects: {} }), [
    '"redirects" must be a list (a JSON array), not an object',
  ]);
  assert.deepEqual(
    checkContent(R, {
      version: 1,
      routes,
      redirects: [
        { from: 'old', to: '/new/' },
        { from: '/a/', to: 'new' },
        { from: '/a/', to: '/b/', status: 307 },
      ],
    }),
    [
      'redirect 1: "from" must be a path that starts with /',
      'redirect 2: "to" must be a path that starts with / or an http(s) URL, without spaces',
      'redirect 3: another redirect is from /a/',
      'redirect 3: "status" is 301 (moved for good, the default) or 302 (for now)',
    ],
  );
});

test("a source's page ({back}) is the page that shows the source, wherever it is", async () => {
  const { sourcePage } = await import('../src/widgets/data.js');
  const pages = {
    home: page('pag-home', {
      type: 'list',
      source: { mode: 'all', from: 'people' },
      config: { template: 'preset:card', columns: '3' },
    }),
    'models/[person]': paramPage('models/[person]', 'people'),
    work: page('pag-work', {
      type: 'list',
      source: { mode: 'all', from: 'projects' },
      config: { template: 'preset:row', columns: '1' },
    }),
  };
  const routing = { routes: { '/models/[person]/': { page: 'pag-mdls', source: 'people' } } };
  assert.equal(sourcePage({ pages, routing }, 'people'), '/models/');
  assert.equal(sourcePage({ pages, routing }, 'projects'), '/work/');
  assert.equal(sourcePage({ pages, routing }, 'places'), '/places/');
});

/** The test site with a [year] page in [person]: a page per year of a person's shoots. */
function nestedSite(redirects) {
  return site(
    redirects,
    {
      'people/[person]/[year]': {
        version: 1,
        kind: 'page',
        id: 'pag-pyea',
        ...paramPage('people/[person]/[year]', 'shoots', { person: 'person', year: 'year' }),
      },
    },
    {
      'sources/shoots.json': {
        version: 1,
        items: [
          { id: 'sec-1', name: 'Dunes', person: 'noor', year: '2024' },
          { id: 'sec-2', name: 'City', person: 'itm-daan', year: '2025' },
        ],
      },
      'sources/shoots.schema.json': {
        version: 1,
        title: 'name',
        properties: [
          { key: 'name', type: 'text' },
          { key: 'person', type: 'text' },
          { key: 'year', type: 'text' },
        ],
      },
    },
  );
}

test('nested [param] pages: a new slug moves the [param] pages that live in it, by pattern', () => {
  const root = nestedSite();
  const r = pagesOp(root, { op: 'slug', id: 'people/[person]', slug: 'models/[person]' });
  assert.equal(r.status, 200, r.body.error);
  assert.deepEqual(read(root, 'routes.json').redirects, [
    { from: '/people/[person]/', to: '/models/[person]/' },
    { from: '/people/[person]/[year]/', to: '/models/[person]/[year]/' },
  ]);
  assert.deepEqual([...sitePaths(readContentDir(root))].filter(isPattern).sort(), [
    '/models/[person]/',
    '/models/[person]/[year]/',
  ]);
  // they live in it: a slug without a [param] last leaves them nowhere
  assert.equal(pagesOp(root, { op: 'slug', id: 'models/[person]', slug: 'models' }).status, 400);
});

test('nested [param] pages: delete one level, to the same outer item when picked', () => {
  const root = nestedSite();
  const file = path.join(root, 'content/en/pages/pag-abou.json');
  fs.writeFileSync(
    file,
    JSON.stringify(
      page('pag-abou', {
        type: 'button',
        label: 'x',
        config: { link: { href: '/people/noor/2024/' } },
      }),
    ),
  );
  // only a pattern above it, not itself or another
  for (const redirect of ['/people/[person]/[year]/', '/about/[person]/', '/people/[x]/'])
    assert.equal(
      pagesOp(root, { op: 'delete', id: 'people/[person]/[year]', redirect }).status,
      400,
      redirect,
    );
  const r = pagesOp(root, {
    op: 'delete',
    id: 'people/[person]/[year]',
    redirect: '/people/[person]/',
  });
  assert.equal(r.status, 200, r.body.error);
  assert.deepEqual(r.body.removed, ['pages/pag-pyea.json']);
  // one line: each item page goes to its own outer page; links to one follow it
  assert.deepEqual(read(root, 'routes.json').redirects, [
    { from: '/people/[person]/[year]/', to: '/people/[person]/' },
  ]);
  assert.equal(pageAt(root, 'about').sections[0].widgets[0].config.link.href, '/people/noor/');
  // No redirect: none (its pages are 404s)
  const gone = nestedSite();
  assert.equal(
    pagesOp(gone, { op: 'delete', id: 'people/[person]/[year]', redirect: null }).status,
    200,
  );
  assert.deepEqual(read(gone, 'routes.json').redirects, []);
});

test('top-level [param] pages: delete takes the ones in it, to home or one picked', () => {
  const root = nestedSite();
  const r = pagesOp(root, { op: 'delete', id: 'people/[person]', redirect: '/' });
  assert.equal(r.status, 200, r.body.error);
  assert.deepEqual(r.body.removed.sort(), ['pages/pag-pslg.json', 'pages/pag-pyea.json']);
  assert.deepEqual(read(root, 'routes.json').redirects, [
    { from: '/people/[person]/', to: '/' },
    { from: '/people/[person]/[year]/', to: '/' },
  ]);
  const again = nestedSite();
  pagesOp(again, { op: 'delete', id: 'people/[person]', redirect: '/about/' });
  assert.deepEqual(read(again, 'routes.json').redirects, [
    { from: '/people/[person]/', to: '/about/' },
    { from: '/people/[person]/[year]/', to: '/about/' },
  ]);
});

test('rename a param: the URLs stay, the levels in it keep matching, redirects follow', () => {
  const root = nestedSite([
    { from: '/p/[person]/[year]/', to: '/people/[person]/[year]/' },
    { from: '/old/', to: '/about/' },
  ]);
  const urls = () =>
    getRoutes(contentFromFiles(readContentDir(root)))
      .map((r) => r.path)
      .sort();
  const before = urls();
  const op = (id, name) =>
    pagesOp(root, { op: 'slug', id, slug: id.replace(/\[[a-z-]+\]$/, `[${name}]`) });
  // not valid, the same, used above it or in it
  for (const name of ['Model', '1x', '', 'person', 'year'])
    assert.equal(op('people/[person]', name).status, 400, name);
  assert.equal(op('people/[person]/[year]', 'person').status, 400);
  const r = op('people/[person]', 'model');
  assert.equal(r.status, 200, r.body.error);
  assert.equal(r.body.slug, 'people/[model]');
  assert.deepEqual(r.body.created, []); // no page file moves: only routes.json changes
  assert.equal(pageAt(root, 'people/[model]').id, 'pag-pslg'); // links by id stay
  // the [year] level still matches its items' "person" field to the outer value: its rule
  // follows the param
  const rules = (id) => pageAt(root, id).sections[0].widgets[0].source.where.rules;
  assert.deepEqual(rules('people/[model]/[year]'), [
    { param: 'model', property: 'person' },
    { param: 'year', property: 'year' },
  ]);
  assert.deepEqual(urls(), before);
  assert.deepEqual(read(root, 'routes.json').redirects, [
    { from: '/p/[model]/[year]/', to: '/people/[model]/[year]/' },
    { from: '/old/', to: '/about/' },
  ]);
  // back again
  assert.equal(op('people/[model]', 'person').status, 200);
  assert.deepEqual(rules('people/[person]/[year]'), [
    { param: 'person', property: 'person' },
    { param: 'year', property: 'year' },
  ]);
  assert.deepEqual(urls(), before);
  // the inner level: renamed alone
  assert.equal(op('people/[person]/[year]', 'when').status, 200);
  assert.deepEqual(urls(), before);
  assert.deepEqual(
    checkContent(
      pageFile('people/[person]/[when]', readContentDir(root)),
      pageAt(root, 'people/[person]/[when]'),
    ),
    [],
  );
});

test('multi-param patterns: in and out of _redirects', () => {
  const list = [{ from: '/p/[person]/[year]/', to: '/people/[person]/[year]/' }];
  assert.deepEqual(buildRedirects(list, new Set(['/people/[person]/[year]/'])).warnings, []);
  assert.match(redirectsText(list), /^\/p\/:person\/:year\/ \/people\/:person\/:year\/ 301$/m);
  // a moved pattern covers the item pages it fits, at any depth (no line of their own)
  const { list: moved } = moveRedirects(
    [],
    new Map([
      ['/people/[person]/[year]/', '/models/[person]/[year]/'],
      ['/people/noor/2024/', '/models/noor/2024/'],
      ['/people/noor/x/y/', '/models/noor/x/y/'],
    ]),
  );
  assert.deepEqual(
    moved.map((r) => r.from),
    ['/people/[person]/[year]/', '/people/noor/x/y/'],
  );
});
