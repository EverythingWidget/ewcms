import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paramPage } from '../helpers/test-layout.mjs';
import {
  entryFor,
  linkPage,
  linksTo,
  pageCards,
  tagOf,
  unlinkPage,
} from '../../src/editor/lib/pages.js';
import { buildRoutes } from '../../src/render/content/routes.js';
import { hrefOf } from '../../src/render/hrefs.js';
import { contentFromFiles, slugOfPage } from '../../src/render/content/files.js';
import { checkContent, routeChecks } from '../../src/render/check/validate.js';
import { routed } from '../helpers/routed.mjs';
import { ownPageRedirects } from '../../src/render/content/redirects.js';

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

test("one card per page, flat, in routes.json's order, each with its slug's path", () => {
  const f = files();
  const cards = pageCards(f);
  assert.deepEqual(
    cards.map((c) => c.path),
    Object.keys(f['routes.json'].routes),
  );
  const by = (path) => cards.find((c) => c.path === path);
  assert.deepEqual(
    [by('/photography/people/').title, by('/photography/people/').template],
    ['People', false],
  );
  const param = by('/photography/people/[person]/');
  assert.deepEqual(
    [param.id, param.slug, param.template, param.count],
    ['pag-pslg', 'photography/people/[person]', true, 1],
  );
  assert.deepEqual(tagOf(param), { text: 'per item · 1', warn: false });
  assert.equal(cards.filter((c) => c.slug.startsWith('photography/people/[')).length, 1);
  assert.deepEqual(
    cards
      .filter((c) => c.linked)
      .map((c) => c.id)
      .sort(),
    ['pag-abou', 'pag-home', 'pag-peop', 'pag-phot', 'pag-plac'],
  );
  assert.deepEqual(
    cards
      .filter((c) => c.fixed)
      .map((c) => c.slug)
      .sort(),
    ['404', 'home'],
  );
});

test("a [param] card counts the pages it builds: none without items, or when its main widget can't decide", () => {
  const count = (f) => pageCards(f).find((r) => r.template).count;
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

test("a card opens its page by id: the page's entry, a [param] page's entry, a site part", () => {
  const PAGES = [
    { kind: 'page', pid: 'pag-home', path: '/', title: 'Home' },
    { kind: 'page', pid: 'pag-peop', path: '/photography/people/', title: 'People' },
    {
      kind: 'page',
      pid: 'pag-pslg',
      path: '/photography/people/[person]/',
      template: 'pag-pslg',
      items: [{ path: '/photography/people/noor/' }],
    },
    { kind: 'part', id: 'header', title: 'Header' },
  ];
  const cards = pageCards(files());
  const card = (slug) => cards.find((c) => c.slug === slug);
  assert.equal(entryFor(PAGES, card('home')).title, 'Home');
  assert.equal(entryFor(PAGES, card('photography/people')).title, 'People');
  assert.equal(entryFor(PAGES, card('photography/people/[person]')).template, 'pag-pslg');
  assert.equal(entryFor(PAGES, { id: 'header', part: true }).title, 'Header');
  const stale = PAGES.map((p) => (p.pid === 'pag-peop' ? { ...p, path: '/was/people/' } : p));
  assert.equal(entryFor(stale, card('photography/people')).path, '/was/people/');
});

test('the menu: a page linked once at the top, by id; unlinking promotes its dropdown', () => {
  const a = linkPage(NAV, 'pag-arch', 'mn-arch');
  assert.deepEqual(a.header.at(-1), { id: 'mn-arch', page: 'pag-arch' });
  assert.equal(linkPage(a, 'pag-arch', 'mn-agai').header.length, a.header.length);
  assert.equal(linkPage(NAV, 'pag-peop', 'mn-peop').header.length, NAV.header.length);
  const u = unlinkPage(NAV, 'pag-phot');
  assert.deepEqual(
    u.header.map((c) => c.page),
    ['pag-home', 'pag-plac', 'pag-peop', 'pag-abou'],
  );
  assert.deepEqual(
    unlinkPage(NAV, 'pag-peop').header[1].children.map((c) => c.page),
    ['pag-plac'],
  );
  assert.equal(NAV.header[1].children[0].page, 'pag-plac');
  assert.equal(linksTo(files(), 'pag-phot', 'pages/pag-phot.json'), 1);
});

test('own page off: the URL opens the first page whose slug is under it (302)', () => {
  const f = files({
    photography: page('pag-phot', 'Photography', { ownPage: false }),
  });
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

test('the selection holds the page id: a slug change keeps the page selected, not the first page', async () => {
  const { pageShowing } = await import('../../src/editor/lib/pages.js');
  const entries = (aboutPath) => [
    { kind: 'page', pid: 'pag-home', path: '/', title: 'Home' },
    { kind: 'page', pid: 'pag-abou', path: aboutPath, title: 'About' },
    { kind: 'page', pid: 'pag-peop', path: '/people/[person]/', template: 'pag-peop', items: [{ path: '/people/noor/' }] },
  ];
  const selected = entries('/about/')[1];
  assert.equal(pageShowing(entries('/studio/about/'), '/about/', selected).pid, 'pag-abou');
  assert.equal(pageShowing(entries('/studio/about/'), '/about/', selected).path, '/studio/about/');
  assert.equal(pageShowing(entries('/about/'), '/people/noor/', selected).pid, 'pag-peop');
  assert.equal(pageShowing(entries('/about/'), '/', selected).pid, 'pag-home');
  assert.equal(pageShowing(entries('/about/'), '/nope/').pid, 'pag-home');
});

test('a page card shows the default language’s own slug when the page has one (slugOfPage)', () => {
  const files = {
    ...routed({ home: page('pag-home', 'Home'), about: page('pag-abou', 'About') }),
    'lang/routes.json': { version: 1, slugs: { 'pag-abou': 'over-ons', 'pag-home': 'begin' } },
  };
  const cards = pageCards(files);
  assert.equal(cards.find((c) => c.id === 'pag-abou').path, '/over-ons/');
  assert.equal(cards.find((c) => c.id === 'pag-home').path, '/');
  assert.equal(slugOfPage(files, 'pag-abou'), 'over-ons');
  assert.equal(slugOfPage(files, 'pag-none'), null);
});
