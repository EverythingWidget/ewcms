import { isRootFile, pageFile } from '../src/render/files.js';
import { readContentDir } from '../src/cli/content.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pagesOp as realPagesOp } from '../src/editor/server/editor-server.mjs';
import { bySlug } from './helpers/page-ids.mjs';
import { editableFiles } from '../src/editor/server/local-data-layer.mjs';
import { rowsOf } from '../src/render/layout/index.js';
import { checkContent, routeChecks } from '../src/render/validate.js';
import { loadContent } from '../src/cli/content.mjs';
import { getRoutes } from '../src/render/routes.js';
import { renderRoute } from '../src/render/render.js';
import { read, paramPage } from '../scripts/test-layout.mjs';
import { tempDir } from './helpers/temp-dir.mjs';
import { routed } from './helpers/routed.mjs';

const pagesOp = bySlug(realPagesOp);

/** content/ in a temp dir: home, 404, about, people (+ [person] and team) and a people source. */
function site() {
  const root = tempDir('pages-');
  const put = (f, data) => {
    const file = path.join(root, isRootFile(f) ? 'content' : 'content/en', f);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data));
  };
  const files = routed(
    {
      home: { version: 1, kind: 'page', id: 'pag-t035' },
      404: { version: 1, kind: 'page', id: 'pag-t036' },
      about: { version: 1, kind: 'page', id: 'pag-t037' },
      people: { version: 1, kind: 'page', id: 'pag-t038' },
      'people/[person]': {
        version: 1,
        kind: 'page',
        id: 'pag-t039',
        ...paramPage('people/[person]', 'people'),
      },
      'people/team': { version: 1, kind: 'page', id: 'pag-t040' },
    },
    { 'sources/people.json': { version: 1, items: [{ id: 'noor' }] } },
  );
  for (const [f, data] of Object.entries(files)) put(f, data);
  return root;
}
const pages = (root) => [...editableFiles(root)].filter((f) => f.startsWith('pages/'));
const fileOf = (root, key) => pageFile(key, readContentDir(root));
const pageAt = (root, key) => read(root, fileOf(root, key));
const addresses = (root) => Object.keys(read(root, 'routes.json').routes).sort();

test('add: a page file and its route, valid slugs only, no overwrites', () => {
  const root = site();
  const r = pagesOp(root, { op: 'add', slug: 'people/new-one', title: 'New one' });
  assert.match(pageAt(root, 'people/new-one').id, /^pag-[a-z0-9]{4}$/);
  assert.equal(r.status, 200);
  assert.equal(r.body.slug, 'people/new-one');
  assert.deepEqual(r.body.created, [fileOf(root, 'people/new-one')]);
  const [heading] = pageAt(root, 'people/new-one').sections;
  assert.deepEqual(
    heading.widgets.map(({ id: _id, ...widget }) => widget),
    [
      {
        type: 'text',
        // its title (the H1) only: no Label line over it (F105)
        body: [{ style: 'title', text: [{ t: 'New one' }] }],
        layout: { base: { row: 17 } },
      },
    ],
  );
  assert.match(heading.id, /^sec-/);
  // below the header: the rows above it empty (sections have no space above)
  assert.equal(heading.spacing, undefined);
  assert.equal(rowsOf(heading), 17); // down to its widget: no rows stored
  assert.deepEqual([heading.rows, heading.height], [undefined, undefined]);
  assert.deepEqual(pagesOp(root, { op: 'add', slug: '/contact/' }).body.created, [
    fileOf(root, 'contact'),
  ]);
  assert.ok(addresses(root).includes('/contact/'));
  // a slug may have slashes without a page at each level; it goes last, before 404
  assert.equal(pagesOp(root, { op: 'add', slug: 'work/2024/spring' }).status, 200);
  const keys = Object.keys(read(root, 'routes.json').routes);
  assert.equal(keys.indexOf('/work/2024/spring/'), keys.indexOf('/404/') - 1);
  for (const slug of ['New One', 'a_b', '', '-x', 'people/team', 'people//x', '../x'])
    assert.equal(pagesOp(root, { op: 'add', slug }).status, 400, slug);
  for (const slug of ['edit', 'home', '404', 'media/x'])
    assert.equal(pagesOp(root, { op: 'add', slug }).status, 400, slug); // reserved first parts
  assert.equal(pagesOp(root, { op: 'add', slug: 'people/[person]/x' }).status, 400);
});

test('add with a [param] in the slug: one page per item of its source, not first, one per place', () => {
  const root = site();
  assert.equal(pagesOp(root, { op: 'add', slug: '[slug]', source: 'people' }).status, 400);
  assert.equal(pagesOp(root, { op: 'add', slug: 'about/[slug]', source: 'nope' }).status, 400);
  assert.equal(pagesOp(root, { op: 'add', slug: 'about/[slug]' }).status, 400); // no source
  const r = pagesOp(root, { op: 'add', slug: 'about/[slug]', source: 'people' });
  assert.deepEqual(r.body.created, [fileOf(root, 'about/[slug]')]);
  assert.deepEqual(read(root, 'routes.json').routes['/about/[slug]/'].source, 'people');
  // its main widget: a From URL List, [slug] matching id (people has no "slug" property)
  const made = pageAt(root, 'about/[slug]');
  const main = made.sections[0].widgets[0];
  assert.equal(made.main, main.id);
  assert.deepEqual(main.source, {
    mode: 'url',
    where: { op: 'and', rules: [{ param: 'slug', property: 'id' }] },
  });
  // what the editor writes passes the validator (its Save refuses anything else)
  assert.deepEqual(checkContent(fileOf(root, 'about/[slug]'), pageAt(root, 'about/[slug]')), []);
  const [section] = pageAt(root, 'about/[slug]').sections;
  assert.deepEqual(
    section.widgets.map((widget) => widget.type),
    ['list'],
  );
  assert.deepEqual(section.widgets[0].config, { template: 'preset:plain', columns: '1' });
  assert.deepEqual([section.height, section.width, section.align], ['full', 'full', undefined]);
  assert.equal(pagesOp(root, { op: 'add', slug: 'about/[other]', source: 'people' }).status, 400);
});

test('a [param] in a [param]: each param once, each on its default field (same name, else id)', () => {
  const root = site();
  const add = (slug, o = {}) => pagesOp(root, { op: 'add', slug, source: 'people', ...o });
  for (const slug of ['people/[person]/[Year]', 'people/[person]/[person]', 'people/[other]'])
    assert.equal(add(slug).status, 400, slug);
  const r = add('people/[person]/[year]', { key: 'year' });
  assert.equal(r.status, 200, r.body.error);
  const data = pageAt(root, 'people/[person]/[year]');
  assert.deepEqual(data.sections[0].widgets[0].source.where.rules, [
    { param: 'person', property: 'id' },
    { param: 'year', property: 'year' },
  ]);
  assert.equal(data.main, data.sections[0].widgets[0].id);
  assert.deepEqual(checkContent(fileOf(root, 'people/[person]/[year]'), data), []);
  assert.equal(add('people/[person]/[month]').status, 400); // one per place
  assert.equal(add('people/[person]/[x]', { key: 'a b' }).status, 400);
});

test('slug: only this page moves (not the pages whose slugs start with it); a redirect, links follow', () => {
  const root = site();
  const before = pages(root);
  const r = pagesOp(root, { op: 'slug', id: 'people', slug: 'models' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.slug, 'models');
  assert.deepEqual(pages(root), before);
  assert.deepEqual(addresses(root), [
    '/',
    '/404/',
    '/about/',
    '/models/',
    '/people/[person]/',
    '/people/team/',
  ]);
  assert.deepEqual(read(root, 'routes.json').redirects, [{ from: '/people/', to: '/models/' }]);
  // slashes: deeper or shallower, no page needed at each level
  assert.equal(pagesOp(root, { op: 'slug', id: 'people/team', slug: 'team' }).body.slug, 'team');
  assert.equal(pagesOp(root, { op: 'slug', id: 'about', slug: 'studio/about' }).status, 200);
  assert.equal(pageAt(root, 'studio/about').view, 'about'); // a built-in view is kept
  for (const slug of ['models', 'X', '[x]', 'studio/[x]/y', 'edit'])
    assert.equal(pagesOp(root, { op: 'slug', id: 'team', slug }).status, 400, slug);
  for (const id of ['home', '404'])
    assert.equal(pagesOp(root, { op: 'slug', id, slug: 'x' }).status, 400, id);
});

test('slug of a [param] page: its items follow by place; a renamed param keeps the URLs', () => {
  const root = site();
  const r = pagesOp(root, { op: 'slug', id: 'people/[person]', slug: 'models/[who]' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(addresses(root).includes('/models/[who]/'));
  // the item page and the pattern redirect (the item through the pattern)
  assert.deepEqual(read(root, 'routes.json').redirects, [
    { from: '/people/[person]/', to: '/models/[who]/' },
  ]);
  assert.deepEqual(
    pageAt(root, 'models/[who]').sections[0].widgets[0].source.where.rules.map((x) => x.param),
    ['who'],
  );
  // only the name: the same URLs, no redirect; the redirects naming it follow
  const r2 = pagesOp(root, { op: 'slug', id: 'models/[who]', slug: 'models/[person]' });
  assert.equal(r2.status, 200, JSON.stringify(r2.body));
  assert.deepEqual(r2.body.added, []);
  assert.deepEqual(read(root, 'routes.json').redirects, [
    { from: '/people/[person]/', to: '/models/[person]/' },
  ]);
});

test('slug: typing a [param] makes the page answer every item URL; its source is picked with it', () => {
  const root = site();
  assert.equal(pagesOp(root, { op: 'slug', id: 'about', slug: 'team/[member]' }).status, 400);
  const r = pagesOp(root, { op: 'slug', id: 'about', slug: 'team/[member]', source: 'people' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(read(root, 'routes.json').routes['/team/[member]/'], {
    page: 'pag-t037',
    source: 'people',
  });
  const page = pageAt(root, 'team/[member]');
  assert.ok(page.main, 'a list of its items to go by');
  const paths = getRoutes(loadContent(root))
    .filter((x) => x.id === 'team/[member]')
    .map((x) => x.path);
  assert.deepEqual(paths, ['/team/noor/']);
  assert.deepEqual(routeChecks(readContentDir(root)).problems, []);
  // the source alone changes in place; back to a plain slug drops it (and "main")
  fs.writeFileSync(
    path.join(root, 'content/en/sources/places.json'),
    JSON.stringify({ version: 1, items: [{ id: 'dam' }] }),
  );
  const s = pagesOp(root, { op: 'slug', id: 'team/[member]', source: 'places' });
  assert.equal(s.status, 200, JSON.stringify(s.body));
  assert.equal(read(root, 'routes.json').routes['/team/[member]/'].source, 'places');
  assert.equal(pagesOp(root, { op: 'slug', id: 'team/[member]', slug: 'team' }).status, 200);
  assert.equal(read(root, 'routes.json').routes['/team/'], 'pag-t037');
  assert.equal(pageAt(root, 'team').main, undefined);
});

test("a page's new slug: its menu link goes there, and the page opens at it when typed", () => {
  const root = withNav(site());
  const html = (url) => {
    const content = loadContent(root);
    const route = getRoutes(content).find((x) => x.path === url);
    return Object.values(renderRoute(route, content)).join('\n');
  };
  assert.match(html('/'), /href="\/people\/"/);
  assert.equal(pagesOp(root, { op: 'slug', id: 'people', slug: 'crew/all' }).status, 200);
  // the menu holds the page's id, no slug: unchanged on disk, its link now the new URL
  assert.deepEqual(read(root, 'header.json').header[1].page, 'pag-t038');
  assert.match(html('/'), /href="\/crew\/all\/"/);
  assert.doesNotMatch(html('/'), /href="\/people\/"/);
  // typed directly: that URL is the page
  assert.equal(getRoutes(loadContent(root)).find((x) => x.path === '/crew/all/')?.pid, 'pag-t038');
});

test('order: reorders routes.json (the Pages list), every URL stays', () => {
  const root = site();
  const before = addresses(root);
  const keys = () => Object.keys(read(root, 'routes.json').routes);
  assert.equal(pagesOp(root, { op: 'order', id: 'people/team', before: 'about' }).status, 200);
  assert.equal(keys().indexOf('/people/team/'), keys().indexOf('/about/') - 1);
  assert.equal(pagesOp(root, { op: 'order', id: 'about' }).status, 200);
  assert.equal(keys().at(-1), '/about/');
  assert.deepEqual(addresses(root), before);
  assert.deepEqual(read(root, 'routes.json').redirects ?? [], []);
  assert.equal(pagesOp(root, { op: 'order', id: 'about', before: 'nope' }).status, 400);
});

test('home: the "/" route points at the page, its old URL redirects there, the old home moves', () => {
  const root = site();
  const before = pages(root);
  const r = pagesOp(root, { op: 'home', id: 'people' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const routes = read(root, 'routes.json');
  assert.equal(routes.routes['/'], 'pag-t038');
  assert.equal(routes.routes['/old-home/'], 'pag-t035');
  assert.equal(routes.routes['/people/'], undefined);
  assert.equal(routes.routes['/people/team/'], 'pag-t040'); // its own slug: stays
  assert.equal(Object.keys(routes.routes)[0], '/');
  assert.deepEqual(r.body.added, [{ from: '/people/', to: '/' }]);
  assert.deepEqual(pages(root), before);
  assert.equal(pageAt(root, 'old-home').view, 'home');
  assert.deepEqual(routeChecks(readContentDir(root)), { problems: [], warnings: [] });
  assert.equal(pagesOp(root, { op: 'home', id: 'home' }).status, 400);
  assert.equal(pagesOp(root, { op: 'home', id: '404' }).status, 400);
  assert.equal(pagesOp(root, { op: 'home', id: 'people/[person]' }).status, 400);
  assert.equal(pagesOp(root, { op: 'home', id: 'old-home' }).status, 200);
  assert.equal(read(root, 'routes.json').routes['/old-home-2/'], 'pag-t038');
});

test('delete removes the page and its route only; home and 404 stay', () => {
  const root = site();
  const r = pagesOp(root, { op: 'delete', id: 'people', redirect: null });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.removed, ['pages/pag-t038.json']);
  assert.deepEqual(addresses(root), [
    '/',
    '/404/',
    '/about/',
    '/people/[person]/',
    '/people/team/',
  ]);
  assert.deepEqual(
    pagesOp(root, { op: 'delete', id: 'people/[person]', redirect: null }).body.removed,
    ['pages/pag-t039.json'],
  );
  assert.equal(pagesOp(root, { op: 'delete', id: 'home' }).status, 400);
  assert.equal(pagesOp(root, { op: 'delete', id: '404' }).status, 400);
  assert.equal(pagesOp(root, { op: 'delete', id: 'people' }).status, 404);
  assert.equal(pagesOp(root, { op: 'delete', id: '../sources/people' }).status, 404);
  // to home when asked: a redirect from its URL
  assert.equal(pagesOp(root, { op: 'delete', id: 'about', redirect: '/' }).status, 200);
  assert.deepEqual(read(root, 'routes.json').redirects, [{ from: '/about/', to: '/' }]);
});

test('an unknown op says so (not "No page")', () => {
  for (const op of ['nuke', 'move', 'rename', 'template']) {
    const r = pagesOp(site(), { op, id: 'about' });
    assert.equal(r.status, 400);
    assert.equal(r.body.error, `Unknown pages op "${op}"`);
  }
});

/** header.json in the test site: About, then People with Team in its dropdown. */
function withNav(root) {
  const nav = {
    version: 1,
    header: [
      { id: 'mn-abou', page: 'pag-t037' },
      { id: 'mn-peop', page: 'pag-t038', children: [{ id: 'mn-team', page: 'pag-t040' }] },
    ],
  };
  // its labels are the language's (content/en/header.json), by item id
  const labels = { 'mn-abou': 'About', 'mn-peop': 'People', 'mn-team': 'Team' };
  const file = path.join(root, 'content/header.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(nav));
  fs.mkdirSync(path.join(root, 'content/en'), { recursive: true });
  fs.writeFileSync(path.join(root, 'content/en/header.json'), JSON.stringify({ version: 1, labels }));
  return root;
}

test('delete without a redirect: its menu item goes (its dropdown moves up); with one it follows', () => {
  const root = withNav(site());
  const r = pagesOp(root, { op: 'delete', id: 'people', redirect: null });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.changed.includes('header.json'));
  assert.deepEqual(
    read(root, 'header.json').header.map((i) => i.id),
    ['mn-abou', 'mn-team'],
  );
  // the deleted page's item takes its label with it
  const own = JSON.parse(fs.readFileSync(path.join(root, 'content/en/header.json'), 'utf8'));
  assert.deepEqual(own.labels, { 'mn-abou': 'About', 'mn-team': 'Team' });
  assert.equal(r.body.broken, 0);

  const root2 = withNav(site());
  const r2 = pagesOp(root2, { op: 'delete', id: 'people/team', redirect: '/about/' });
  assert.equal(r2.status, 200, JSON.stringify(r2.body));
  assert.deepEqual(read(root2, 'header.json').header[1].children, [
    { id: 'mn-team', page: 'pag-t037' },
  ]);
});

test('duplicate: a copy next to it, a new id, "-copy" and " copy", its slug + "-copy" (F99)', () => {
  const root = site();
  const r = pagesOp(root, { op: 'duplicate', id: 'people' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.slug, 'people-copy');
  assert.deepEqual(r.body.created, [fileOf(root, 'people-copy')]);
  const copy = pageAt(root, 'people-copy');
  assert.match(copy.id, /^pag-[a-z0-9]{4}$/);
  assert.notEqual(copy.id, 'pag-t038');
  assert.equal(copy.meta.title, 'People copy');
  // again: the next free slug; a slug with slashes keeps them
  assert.equal(pagesOp(root, { op: 'duplicate', id: 'people' }).body.slug, 'people-copy-2');
  assert.equal(pagesOp(root, { op: 'duplicate', id: 'people/team' }).body.slug, 'people/team-copy');
  // not home, 404 or a [param] page
  for (const id of ['home', '404', 'people/[person]'])
    assert.equal(pagesOp(root, { op: 'duplicate', id }).status, 400, id);
  fs.rmSync(root, { recursive: true, force: true });
});
