// #168: the four bad-id messages #157 left say why the id is wrong, with the same reason helper:
// the route's page (routes.json), a link's "page", a page's "main" and a synced section reference.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkContent } from '../src/render/validate.js';
import { linkProblem } from '../src/render/hrefs.js';
import { lay } from '../scripts/test-layout.mjs';

const page = (more = {}, sections) => ({
  version: 1,
  kind: 'page',
  id: 'pag-ab12',
  ...more,
  sections: sections ?? [
    { id: 'sec-ab12', widgets: [lay({ id: 'wdg-ab12', type: 'text', body: [] })] },
  ],
});
const joined = (file, d) => checkContent(file, d).join('\n');

test('a route whose page is a bad id says why (#168)', () => {
  const routes = (p) =>
    joined('routes.json', { version: 1, routes: { '/': 'pag-ab12', '/about/': p } });
  assert.match(
    routes('pag-ab'),
    /route \/about\/: its page must be a page id like "pag-k3x9": it is too short \(2, needs 4 to 12\)/,
  );
  assert.match(
    routes('pg-ab12'),
    /route \/about\/: its page must be a page id like "pag-k3x9": it starts with "pg-", not "pag-"/,
  );
  assert.deepEqual(
    checkContent('routes.json', { version: 1, routes: { '/': 'pag-ab12', '/about/': 'pag-cd34' } }),
    [],
  );
});

test('a link whose page is a bad id says why (#168)', () => {
  assert.match(
    linkProblem({ page: 'pag-ab' }),
    /"page" must be a page id like "pag-k3x9": it is too short \(2, needs 4 to 12\)/,
  );
  assert.match(linkProblem({ page: 'pag-ab_1' }), /it has "_": only lowercase letters and digits/);
  assert.equal(linkProblem({ page: 'pag-ab12' }), null);
});

test('a page whose main is a bad id says why (#168)', () => {
  const main = (m) => joined('pages/pag-ab12.json', page({ main: m }));
  assert.match(
    main('wdg-ab'),
    /"main" must be the id of one of its widgets, a widget id like "wdg-7qpa": it is too short \(2, needs 4 to 12\)/,
  );
  assert.match(main('btn-abcd'), /it starts with "btn-", not "wdg-"/);
  assert.deepEqual(checkContent('pages/pag-ab12.json', page({ main: 'wdg-ab12' })), []);
});

test('a synced section reference with a bad id says why (#168)', () => {
  const ref = (sy) =>
    joined(
      'pages/pag-ab12.json',
      page({}, [
        { id: 'sec-ab12', synced: sy },
        { id: 'sec-cd34', widgets: [lay({ id: 'wdg-ab12', type: 'text', body: [] })] },
      ]),
    );
  assert.match(
    ref('sy-ab'),
    /section 1: "synced" must be a synced section id like "sy-k3x9": it is too short \(2, needs 4 to 12\)/,
  );
  assert.match(ref('synced-ab12'), /it starts with "synced-", not "sy-"/);
});
