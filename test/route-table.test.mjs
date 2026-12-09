// routes.json (issue #26): every address of the site in one file, "/path/": page id.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readContentDir } from '../src/cli/content.mjs';
import { buildRoutes } from '../src/render/routes.js';
import { contentFromFiles, isPattern } from '../src/render/files.js';
import { checkContent, routeChecks } from '../src/render/validate.js';
import { paramPage } from '../scripts/test-layout.mjs';
import { SITE_A } from './fixtures/index.mjs';

const page = (id, title) => ({ version: 1, kind: 'page', id, title });
const site = (routes, more = {}) => ({
  'site.json': { version: 1, name: 'S', url: 'https://s.example' },
  'pages/pag-aaaa.json': page('pag-aaaa', 'A'),
  'pages/pag-bbbb.json': page('pag-bbbb', 'B'),
  'routes.json': { version: 1, routes },
  ...more,
});
const paths = (files) => buildRoutes(contentFromFiles(files)).routes.map((r) => [r.path, r.title]);

test('the build makes exactly the fixed addresses in routes.json, plus the item pages', () => {
  const files = readContentDir(SITE_A);
  const built = buildRoutes(contentFromFiles(files)).routes;
  const fixed = Object.keys(files['routes.json'].routes).filter((p) => !isPattern(p));
  assert.deepEqual(
    built
      .filter((r) => !r.template)
      .map((r) => r.path)
      .sort(),
    fixed.sort(),
  );
  const patterns = Object.entries(files['routes.json'].routes).filter(([p]) => isPattern(p));
  assert.ok(patterns.length > 0);
  for (const [, { page }] of patterns)
    assert.ok(built.some((r) => r.template === `pages/${page}.json`));
});

test('home is the page at "/": one line changes it; an address change moves the page', () => {
  assert.deepEqual(
    paths(site({ '/': 'pag-aaaa', '/b/': 'pag-bbbb' })).map(([p]) => p),
    ['/', '/b/'],
  );
  const swapped = buildRoutes(
    contentFromFiles(site({ '/': 'pag-bbbb', '/a/': 'pag-aaaa' })),
  ).routes;
  assert.deepEqual(
    swapped.map((r) => [r.path, r.file]),
    [
      ['/', 'pages/pag-bbbb.json'],
      ['/a/', 'pages/pag-aaaa.json'],
    ],
  );
});

test('routeChecks: a missing page, one page twice, a missing source, an id that is not its file name', () => {
  const problems = (files) => routeChecks(files).problems.join('\n');
  assert.deepEqual(routeChecks(site({ '/': 'pag-aaaa', '/b/': 'pag-bbbb' })), {
    problems: [],
    warnings: [],
  });
  assert.match(
    problems(site({ '/': 'pag-aaaa', '/c/': 'pag-cccc' })),
    /route \/c\/: there is no page pag-cccc/,
  );
  assert.match(problems(site({ '/': 'pag-aaaa', '/a/': 'pag-aaaa' })), /pag-aaaa is already at \//);
  const tpl = { ...page('pag-cccc', 'C'), ...paramPage('b/[x]', 'people') };
  const pattern = site(
    { '/': 'pag-aaaa', '/b/': 'pag-bbbb', '/b/[x]/': { page: 'pag-cccc', source: 'people' } },
    { 'pages/pag-cccc.json': tpl },
  );
  assert.match(problems(pattern), /route \/b\/\[x\]\/: there is no source "people"/);
  assert.deepEqual(
    routeChecks({ ...pattern, 'sources/people.json': { version: 1, items: [] } }).problems,
    [],
  );
  assert.match(
    problems(site({ '/': 'pag-aaaa' }, { 'pages/pag-bbbb.json': page('pag-xxxx', 'B') })),
    /pag-bbbb\.json: "id" must be "pag-bbbb"/,
  );
  assert.match(
    problems({ 'pages/pag-aaaa.json': page('pag-aaaa', 'A') }),
    /routes\.json is missing/,
  );
});

test('routeChecks: a page with no route is a warning (a draft), not a problem', () => {
  const r = routeChecks(site({ '/': 'pag-aaaa' }));
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.warnings, [
    'content/en/pages/pag-bbbb.json: no route in routes.json: not on the site',
  ]);
  assert.deepEqual(
    paths(site({ '/': 'pag-aaaa' })).map(([p]) => p),
    ['/'],
  );
});

test('routes.json shape: a [param] route needs its source; one [param] route per place', () => {
  const check = (routes) => checkContent('routes.json', { version: 1, routes }).join('\n');
  assert.equal(check({ '/': 'pag-aaaa', '/b/[x]/': { page: 'pag-cccc', source: 'people' } }), '');
  assert.match(check({ '/b/[x]/': 'pag-cccc' }), /a \[param\] route needs "source"/);
  assert.match(
    check({ '/b/': { page: 'pag-bbbb', source: 'people' } }),
    /"source" is only for a \[param\] route/,
  );
  assert.match(
    check({
      '/b/[x]/': { page: 'pag-cccc', source: 'a' },
      '/b/[y]/': { page: 'pag-dddd', source: 'b' },
    }),
    /route \/b\/\[y\]\/: \/b\/\[x\]\/ is the same URL/,
  );
  assert.match(check({ about: 'pag-aaaa' }), /starts and ends with \//);
  assert.match(check({ '/a/': 'about' }), /a page id like/);
  assert.match(
    checkContent('routes.json', { version: 1, routes: {}, pages: [] }).join(),
    /"pages" is not a routes.json key/,
  );
});
