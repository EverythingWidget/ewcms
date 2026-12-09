// The Pages list (src/editor/lib/pages.js): flat, one row per page with its slug; the menu
// (header.json) is the only tree and links pages by id.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paramPage } from '../scripts/test-layout.mjs';
import {
  entryFor,
  linkPage,
  linksTo,
  pageRows,
  tagOf,
  unlinkPage,
} from '../src/editor/lib/pages.js';
import { buildRoutes } from '../src/render/routes.js';
import { hrefOf } from '../src/render/hrefs.js';
import { contentFromFiles } from '../src/render/files.js';
import { checkContent, routeChecks } from '../src/render/validate.js';
import { routed } from './helpers/routed.mjs';
import { ownPageRedirects } from '../src/render/redirects.js';

const page = (id, title, more = {}) => ({
  version: 1,
  kind: 'page',
  id,
  sections: [
    {
      id: 'sec-aaaa',
      widgets: [{ id: 'wdg-aaaa', type: 'text', body: [{ style: 'title', text: [{ t: title }] }] }],
    },
  ],
  ...more,
});
const NAV = {
  version: 1,
  header: [
    { label: 'Home', page: 'pag-home' },
    {
      label: 'Photography',
      page: 'pag-phot',
      children: [
        { label: 'Places', page: 'pag-plac' },
        { label: 'People', page: 'pag-peop' },
      ],
    },
    { label: 'About', page: 'pag-abou' },
  ],
};
const files = (more = {}) =>
  routed({
    'site.json': { name: 'Site', title: 'Site home' },
    'header.json': NAV,
    home: page('pag-home', 'Home'),
    404: page('pag-nf00', 'Not found'),
    about: page('pag-abou', 'About'),
    old: page('pag-old0', 'Old portfolio'),
    photography: page('pag-phot', 'Photography'),
    'photography/people': page('pag-peop', 'People'),
    'photography/people/[person]': {
      ...page('pag-pslg', 'x'),
      ...paramPage('photography/people/[person]', 'people'),
    },
    'photography/places': page('pag-plac', 'Places'),
    'photography/archive': page('pag-arch', 'Archive'),
    'sources/people.json': { version: 1, items: [{ id: 'itm-aaaa', name: 'Noor' }] },
    ...more,
  });

test("one row per page, flat, in routes.json's order, each with its slug's path", () => {
  const f = files();
  const rows = pageRows(f);
  assert.deepEqual(
    rows.map((r) => r.path),
    Object.keys(f['routes.json'].routes),
  );
  const by = (path) => rows.find((r) => r.path === path);
  // a nested slug and a [param] slug: one row each, the pattern as its path
  assert.deepEqual(
    [by('/photography/people/').title, by('/photography/people/').template],
    ['People', false],
  );
  const param = by('/photography/people/[person]/');
  assert.deepEqual(
    [param.id, param.template, param.count],
    ['photography/people/[person]', true, 1],
  );
  assert.deepEqual(tagOf(param), { text: 'per item · 1', warn: false });
  assert.equal(rows.filter((r) => r.id.startsWith('photography/people/[')).length, 1);
  // linked: in the menu (by id); fixed: home and 404
  assert.deepEqual(
    rows
      .filter((r) => r.linked)
      .map((r) => r.pid)
      .sort(),
    ['pag-abou', 'pag-home', 'pag-peop', 'pag-phot', 'pag-plac'],
  );
  assert.deepEqual(
    rows
      .filter((r) => r.fixed)
      .map((r) => r.id)
      .sort(),
    ['404', 'home'],
  );
});

test("a [param] row counts the pages it builds: none without items, or when its main widget can't decide", () => {
  const count = (f) => pageRows(f).find((r) => r.template).count;
  assert.equal(count(files()), 1);
  assert.equal(count(files({ 'sources/people.json': { version: 1, items: [] } })), 0);
  const broken = files({
    'photography/people/[person]': {
      ...page('pag-pslg', 'x'),
      ...paramPage('photography/people/[person]', 'people', { person: 'nope' }),
    },
  });
  assert.equal(count(broken), 0);
});

test("a row opens its page: the page at its path, a [param] page's entry, a site part", () => {
  const PAGES = [
    { kind: 'page', path: '/', title: 'Home' },
    { kind: 'page', path: '/photography/people/', title: 'People' },
    {
      kind: 'page',
      path: '/photography/people/[person]/',
      template: 'photography/people/[person]',
      items: [{ path: '/photography/people/noor/' }],
    },
    { kind: 'part', id: 'header', title: 'Header' },
  ];
  const rows = pageRows(files());
  const row = (id) => rows.find((r) => r.id === id);
  assert.equal(entryFor(PAGES, row('home')).title, 'Home');
  assert.equal(entryFor(PAGES, row('photography/people')).title, 'People');
  assert.equal(
    entryFor(PAGES, row('photography/people/[person]')).template,
    'photography/people/[person]',
  );
  assert.equal(entryFor(PAGES, { id: 'header', part: true }).title, 'Header');
});

test('the menu: a page linked once at the top, by id; unlinking promotes its dropdown', () => {
  const a = linkPage(NAV, 'pag-arch', 'Archive');
  assert.deepEqual(a.header.at(-1), { label: 'Archive', page: 'pag-arch' });
  assert.equal(linkPage(a, 'pag-arch', 'Again').header.length, a.header.length);
  assert.equal(linkPage(NAV, 'pag-peop', 'People').header.length, NAV.header.length); // in a dropdown
  const u = unlinkPage(NAV, 'pag-phot');
  assert.deepEqual(
    u.header.map((c) => c.page),
    ['pag-home', 'pag-plac', 'pag-peop', 'pag-abou'],
  );
  assert.deepEqual(
    unlinkPage(NAV, 'pag-peop').header[1].children.map((c) => c.page),
    ['pag-plac'],
  );
  assert.equal(NAV.header[1].children[0].page, 'pag-plac'); // unchanged
  assert.equal(linksTo(files(), 'pag-phot', 'pages/pag-phot.json'), 1);
});

test('own page off: the URL opens the first page whose slug is under it (302)', () => {
  const f = files({
    photography: page('pag-phot', 'Photography', { ownPage: false }),
  });
  // the site: /photography/ redirects (302) there, links go straight there
  const content = contentFromFiles(f);
  const { routes } = buildRoutes(content);
  const r = routes.find((x) => x.path === '/photography/');
  assert.equal(r.redirect, '/photography/places/');
  assert.equal(r.noindex, true);
  assert.equal(hrefOf({ ...content, routes }, { page: 'pag-phot' }), '/photography/places/');
  assert.deepEqual(ownPageRedirects(routes), [
    { from: '/photography/', to: '/photography/places/', status: 302 },
  ]);
  assert.deepEqual(routeChecks(f).problems, []);
  assert.match(
    routeChecks(files({ home: { ...page('pag-home', 'H'), ownPage: false } })).problems.join(),
    /"ownPage" is not for home/,
  );
  assert.notDeepEqual(
    checkContent('pages/pag-abou.json', { ...page('pag-abou', 'A'), ownPage: true }),
    [],
  );
});
