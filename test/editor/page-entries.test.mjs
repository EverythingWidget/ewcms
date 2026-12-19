import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getRoutes } from '../../src/render/content/routes.js';
import { contentFromFiles } from '../../src/render/content/files.js';
import { pageEntries, pageMenu, templateEntries } from '../../src/editor/lib/page-entries.js';

const page = (id, title) => ({ version: 1, kind: 'page', id, meta: { title }, sections: [] });
const FILES = {
  'site.json': { version: 1, name: 'Site', title: 'Site' },
  'header.json': { version: 1, header: [{ label: 'About', page: 'pag-ab12' }] },
  'footer.json': { version: 1 },
  'routes.json': { version: 1, routes: { '/': 'pag-home', '/about/': 'pag-ab12', '/about/team/': 'pag-tm12' } },
  'pages/pag-home.json': page('pag-home', 'Home'),
  'pages/pag-ab12.json': page('pag-ab12', 'About'),
  'pages/pag-tm12.json': page('pag-tm12', 'Team'),
  'templates/tpl-bbbb.json': { name: 'Card B' },
  'templates/tpl-aaaa.json': { name: 'Card A' },
};
const routes = getRoutes(contentFromFiles(FILES), { unbuilt: true });

test('pageEntries: every page, grouped by its folder', () => {
  const byPath = Object.fromEntries(pageEntries(FILES, routes).map((e) => [e.path, e]));
  assert.equal(byPath['/'].group, 'Pages');
  assert.equal(byPath['/about/'].group, '/about/');
  assert.equal(byPath['/about/team/'].group, '/about/');
  assert.equal(byPath['/about/'].pid, 'pag-ab12');
});

test('templateEntries: the item templates, sorted by id', () => {
  assert.deepEqual(
    templateEntries(FILES).map((t) => [t.kind, t.id, t.title]),
    [
      ['item-template', 'tpl-aaaa', 'Card A'],
      ['item-template', 'tpl-bbbb', 'Card B'],
    ],
  );
});

test('pageMenu: Header and Footer, then the templates, then the pages', () => {
  const menu = pageMenu(FILES, routes);
  assert.deepEqual(
    menu.slice(0, 4).map((e) => e.id || e.path),
    ['header', 'footer', 'tpl-aaaa', 'tpl-bbbb'],
  );
  assert.equal(menu.filter((e) => e.kind === 'page').length, pageEntries(FILES, routes).length);
});
