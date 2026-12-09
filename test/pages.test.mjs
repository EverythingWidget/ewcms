import { isRootFile, pageFile } from '../src/render/files.js';
import { readContentDir } from '../src/cli/content.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pagesOp } from '../src/editor/server/editor-server.mjs';
import { editableFiles } from '../src/editor/server/local-data-layer.mjs';
import { rowsOf } from '../src/render/layout/index.js';
import { checkContent, routeChecks } from '../src/render/validate.js';
import { read, paramPage } from '../scripts/test-layout.mjs';
import { tempDir } from './helpers/temp-dir.mjs';
import { routed } from './helpers/routed.mjs';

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
      about: { version: 1, kind: 'page', id: 'pag-t037', title: 'About' },
      people: { version: 1, kind: 'page', id: 'pag-t038', title: 'People' },
      'people/[person]': {
        version: 1,
        kind: 'page',
        id: 'pag-t039',
        ...paramPage('people/[person]', 'people'),
      },
      'people/team': { version: 1, kind: 'page', id: 'pag-t040', title: 'Team' },
    },
    { 'sources/people.json': { version: 1, items: [{ slug: 'noor' }] } },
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
  const r = pagesOp(root, { op: 'add', parent: 'people', name: 'new-one', title: 'New one' });
  assert.match(pageAt(root, 'people/new-one').id, /^pag-[a-z0-9]{4}$/);
  assert.equal(r.status, 200);
  assert.equal(r.body.id, 'people/new-one');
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
  assert.deepEqual(pagesOp(root, { op: 'add', name: 'contact' }).body.created, [
    fileOf(root, 'contact'),
  ]);
  assert.ok(addresses(root).includes('/contact/'));
  for (const name of ['New One', 'a_b', '', '-x', 'team'])
    assert.equal(pagesOp(root, { op: 'add', parent: 'people', name }).status, 400, name);
  for (const name of ['edit', 'home', '404'])
    assert.equal(pagesOp(root, { op: 'add', name }).status, 400, name); // reserved at the root
  assert.equal(pagesOp(root, { op: 'add', parent: 'nope', name: 'x' }).status, 400);
  assert.equal(pagesOp(root, { op: 'add', parent: '../x', name: 'x' }).status, 400);
  assert.equal(pagesOp(root, { op: 'add', parent: 'people/[person]', name: 'x' }).status, 400);
});

test('template: a :param route with its source under a page, one per place, not at the root', () => {
  const root = site();
  assert.equal(pagesOp(root, { op: 'template', source: 'people' }).status, 400);
  assert.equal(pagesOp(root, { op: 'template', parent: 'about', source: 'nope' }).status, 400);
  const r = pagesOp(root, { op: 'template', parent: 'about', source: 'people' });
  assert.deepEqual(r.body.created, [fileOf(root, 'about/[slug]')]);
  assert.deepEqual(read(root, 'routes.json').routes['/about/:slug/'].source, 'people');
  // its main widget: a From URL List, [slug] matching slug (people has no "slug" param field)
  const made = pageAt(root, 'about/[slug]');
  const main = made.sections[0].widgets[0];
  assert.equal(made.main, main.id);
  assert.deepEqual(main.source, {
    mode: 'url',
    where: { op: 'and', rules: [{ param: 'slug', property: 'slug' }] },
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
  assert.equal(pagesOp(root, { op: 'template', parent: 'about', source: 'people' }).status, 400);
});

test('rename changes the addresses in routes.json, no page file moves; a built-in view is kept', () => {
  const root = site();
  const before = pages(root);
  const r = pagesOp(root, { op: 'rename', id: 'people', name: 'models' });
  assert.equal(r.status, 200);
  assert.equal(r.body.id, 'models');
  assert.deepEqual(pages(root), before);
  assert.deepEqual(addresses(root), [
    '/',
    '/404/',
    '/about/',
    '/models/',
    '/models/:person/',
    '/models/team/',
  ]);
  assert.equal(pageAt(root, 'models').view, undefined); // no built-in view
  assert.equal(pageAt(root, 'models/team').view, undefined);
  assert.equal(pagesOp(root, { op: 'rename', id: 'about', name: 'models' }).status, 400);
  assert.equal(pagesOp(root, { op: 'rename', id: 'models/[person]', name: 'X' }).status, 400);
  assert.equal(pagesOp(root, { op: 'rename', id: '404', name: 'x' }).status, 400);
  assert.equal(pagesOp(root, { op: 'rename', id: 'home', name: 'x' }).status, 400);
  // a page with a built-in view keeps it under its new name
  assert.equal(pagesOp(root, { op: 'rename', id: 'about', name: 'me' }).status, 200);
  assert.equal(pageAt(root, 'me').view, 'about');
});

test('home: the "/" route points at the page, its old URL redirects there, the old home moves', () => {
  const root = site();
  const before = pages(root);
  const r = pagesOp(root, { op: 'home', id: 'about' });
  assert.equal(r.status, 200);
  const routes = read(root, 'routes.json');
  assert.equal(routes.routes['/'], 'pag-t037');
  assert.equal(routes.routes['/old-home/'], 'pag-t035');
  assert.equal(routes.routes['/about/'], undefined);
  assert.equal(Object.keys(routes.routes)[0], '/');
  assert.deepEqual(routes.redirects, [{ from: '/about/', to: '/' }]);
  assert.deepEqual(r.body.added, [{ from: '/about/', to: '/' }]);
  assert.deepEqual(pages(root), before);
  assert.equal(pageAt(root, 'home').view, 'about');
  assert.equal(pageAt(root, 'old-home').view, 'home');
  assert.deepEqual(routeChecks(readContentDir(root)), { problems: [], warnings: [] });
  assert.equal(pagesOp(root, { op: 'home', id: 'home' }).status, 400);
  assert.equal(pagesOp(root, { op: 'home', id: '404' }).status, 400);
  assert.equal(pagesOp(root, { op: 'home', id: 'people' }).status, 400); // has sub pages
  assert.equal(pagesOp(root, { op: 'home', id: 'people/[person]' }).status, 400);
  assert.equal(pagesOp(root, { op: 'home', id: 'old-home' }).status, 200);
  assert.equal(read(root, 'routes.json').routes['/old-home-2/'], 'pag-t037');
});

test('delete removes the page, the pages under it and their routes; home and 404 stay', () => {
  const root = site();
  assert.deepEqual(pagesOp(root, { op: 'delete', id: 'people/[person]' }).body.removed, [
    'pages/pag-t039.json',
  ]);
  const r = pagesOp(root, { op: 'delete', id: 'people' });
  assert.deepEqual(r.body.removed.sort(), ['pages/pag-t038.json', 'pages/pag-t040.json']);
  assert.deepEqual(pages(root), [
    'pages/pag-t035.json',
    'pages/pag-t036.json',
    'pages/pag-t037.json',
  ]);
  assert.deepEqual(addresses(root), ['/', '/404/', '/about/']);
  assert.equal(pagesOp(root, { op: 'delete', id: 'home' }).status, 400);
  assert.equal(pagesOp(root, { op: 'delete', id: '404' }).status, 400);
  assert.equal(pagesOp(root, { op: 'delete', id: 'people' }).status, 404);
  assert.equal(pagesOp(root, { op: 'delete', id: '../sources/people' }).status, 404);
});

test('an unknown op says so (not "No page")', () => {
  const r = pagesOp(site(), { op: 'nuke', id: 'about' });
  assert.equal(r.status, 400);
  assert.equal(r.body.error, 'Unknown pages op "nuke"');
});

test('template in a template: a named [param] folder in a [param] folder, one per folder', () => {
  const root = site();
  const op = (o) => pagesOp(root, { op: 'template', source: 'people', ...o });
  // its name: a param name, not one already in its URL
  for (const param of ['Year', '1y', 'a_b', ''])
    assert.equal(op({ parent: 'people/[person]', param }).status, 400, param);
  assert.equal(op({ parent: 'people/[person]', param: 'person' }).status, 400);
  assert.equal(op({ parent: 'people', param: 'other' }).status, 400); // people has [person]
  const r = op({ parent: 'people/[person]', param: 'year', key: 'year' });
  assert.equal(r.status, 200, r.body.error);
  assert.deepEqual(r.body.created, [fileOf(root, 'people/[person]/[year]')]);
  const data = pageAt(root, 'people/[person]/[year]');
  // each param on its default field (same name, else slug); the new one on its key
  assert.deepEqual(data.sections[0].widgets[0].source.where.rules, [
    { param: 'person', property: 'slug' },
    { param: 'year', property: 'year' },
  ]);
  assert.equal(data.main, data.sections[0].widgets[0].id);
  assert.deepEqual(checkContent(fileOf(root, 'people/[person]/[year]'), data), []);
  assert.equal(op({ parent: 'people/[person]', param: 'month' }).status, 400); // one per folder
  assert.equal(op({ parent: 'people/[person]', param: 'x', key: 'a b' }).status, 400);
  // a page in a [param] folder: no
  assert.equal(
    pagesOp(root, { op: 'add', parent: 'people/[person]/[year]', name: 'x' }).status,
    400,
  );
  // delete the outer one: both go
  const both = [fileOf(root, 'people/[person]/[year]'), fileOf(root, 'people/[person]')].sort();
  assert.deepEqual(
    pagesOp(root, { op: 'delete', id: 'people/[person]' }).body.removed.sort(),
    both,
  );
});

test('move: a page under another page, its name kept; links follow, no redirect', () => {
  const root = site();
  const put = (f, data) =>
    fs.writeFileSync(
      path.join(root, isRootFile(f) ? 'content' : 'content/en', f),
      JSON.stringify(data),
    );
  put('pages/pag-t037.json', {
    version: 1,
    kind: 'page',
    id: 'pag-t037',
    title: 'About',
    sections: [
      {
        id: 'sec-aaaa',
        widgets: [
          {
            id: 'wdg-aaaa',
            type: 'text',
            body: [{ style: 'paragraph', text: [{ t: 'x', link: { href: '/people/team/#top' } }] }],
          },
        ],
      },
    ],
  });
  const r = pagesOp(root, { op: 'move', id: 'people/team', parent: 'about' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.id, 'about/team');
  assert.deepEqual(r.body.added, []);
  assert.ok(addresses(root).includes('/about/team/'));
  assert.ok(!addresses(root).includes('/people/team/'));
  assert.equal(
    pageAt(root, 'about').sections[0].widgets[0].body[0].text[0].link.href,
    '/about/team/#top',
  );
  assert.deepEqual(read(root, 'routes.json').redirects ?? [], []);
  // to the top and back
  assert.equal(pagesOp(root, { op: 'move', id: 'about/team', parent: '' }).body.id, 'team');
});

test('move refuses: a taken name, into itself, a [param] folder, home and 404, nowhere', () => {
  const root = site();
  pagesOp(root, { op: 'add', parent: 'about', name: 'team' });
  const move = (o) => pagesOp(root, { op: 'move', ...o });
  const clash = move({ id: 'people/team', parent: 'about' });
  assert.equal(clash.status, 400);
  assert.match(clash.body.error, /already exists/);
  assert.equal(move({ id: 'people', parent: 'people/team' }).status, 400);
  assert.equal(move({ id: 'about', parent: 'people/[person]' }).status, 400);
  assert.equal(move({ id: 'people/[person]', parent: 'about' }).status, 400);
  assert.equal(move({ id: 'home', parent: 'about' }).status, 400);
  assert.equal(move({ id: '404', parent: 'about' }).status, 400);
  assert.equal(move({ id: 'about', parent: 'nope' }).status, 400);
  assert.equal(move({ id: 'about', parent: '' }).status, 400); // there already
  assert.ok(addresses(root).includes('/people/team/'));
});

/** header.json in the test site: About, then People with Team in its dropdown. */
function withNav(root) {
  const nav = {
    version: 1,
    header: [
      { label: 'About', page: 'pag-t037' },
      { label: 'People', page: 'pag-t038', children: [{ label: 'Team', page: 'pag-t040' }] },
    ],
  };
  const file = path.join(root, 'content/header.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(nav));
  return root;
}

test('move refuses a reserved name at the top (and anything else listed there)', () => {
  const root = site();
  for (const name of ['edit', 'assets', 'media', 'sandbox']) {
    pagesOp(root, { op: 'add', parent: 'about', name });
    const r = pagesOp(root, { op: 'move', id: `about/${name}`, parent: '' });
    assert.equal(r.status, 400, name);
    assert.match(r.body.error, /reserved/);
  }
  assert.equal(pagesOp(root, { op: 'add', parent: '', name: 'sandbox' }).status, 400);
});

test('move with link: moved and in the menu at that place, in one op on disk', () => {
  const root = withNav(site());
  pagesOp(root, { op: 'add', parent: 'about', name: 'press', title: 'Press' });
  const pid = pageAt(root, 'about/press').id;
  const r = pagesOp(root, {
    op: 'move',
    id: 'about/press',
    parent: 'people',
    link: { parentPid: 'pag-t038', place: { before: 'pag-t040' } },
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.changed.includes('header.json'));
  assert.deepEqual(
    read(root, 'header.json').header[1].children.map((c) => [c.label, c.page]),
    [
      ['Press', pid],
      ['Team', 'pag-t040'],
    ],
  );
  // a place it can't go (a dropdown into a dropdown): refused before anything moves
  pagesOp(root, { op: 'add', parent: 'about', name: 'blog' });
  const bad = pagesOp(root, {
    op: 'move',
    id: 'about/blog',
    parent: 'people',
    link: { parentPid: 'pag-t038', place: { before: 'pag-nope' } },
  });
  assert.equal(bad.status, 400);
  assert.ok(addresses(root).includes('/about/blog/'));
});

test('delete without a redirect: its menu items go too (dropdown moves up); with one they follow', () => {
  const root = withNav(site());
  const r = pagesOp(root, { op: 'delete', id: 'people', redirect: null });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.changed.includes('header.json'));
  // People and Team (in it) are gone with the folder: both out of the menu, none broken
  assert.deepEqual(
    read(root, 'header.json').header.map((i) => i.label),
    ['About'],
  );
  assert.equal(r.body.broken, 0);

  const root2 = withNav(site());
  const r2 = pagesOp(root2, { op: 'delete', id: 'people/team', redirect: '/about/' });
  assert.equal(r2.status, 200, JSON.stringify(r2.body));
  assert.deepEqual(read(root2, 'header.json').header[1].children, [
    { label: 'Team', page: 'pag-t037' },
  ]);
});

test('duplicate: a copy next to it, a new id, "-copy" and " copy", not its sub pages (F99)', () => {
  const root = site();
  const r = pagesOp(root, { op: 'duplicate', id: 'people' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.id, 'people-copy');
  assert.deepEqual(r.body.created, [fileOf(root, 'people-copy')]);
  const copy = pageAt(root, 'people-copy');
  assert.match(copy.id, /^pag-[a-z0-9]{4}$/);
  assert.notEqual(copy.id, 'pag-t038');
  assert.equal(copy.meta.title, 'People copy');
  assert.ok(!addresses(root).some((a) => a.startsWith('/people-copy/team')));
  // again: the next free name; a sub page next to itself
  assert.equal(pagesOp(root, { op: 'duplicate', id: 'people' }).body.id, 'people-copy-2');
  assert.equal(pagesOp(root, { op: 'duplicate', id: 'people/team' }).body.id, 'people/team-copy');
  // not home, 404 or a [param] page
  for (const id of ['home', '404', 'people/[person]'])
    assert.equal(pagesOp(root, { op: 'duplicate', id }).status, 400, id);
  fs.rmSync(root, { recursive: true, force: true });
});
