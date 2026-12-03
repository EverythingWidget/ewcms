// A source's "link" property (#5): a link object like every other link ({ page } | { item } |
// { href }); an old text reads as its href, `ewcms check` warns about it, '' is no link.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkItems, newItemOf, sourceWarnings } from '../src/render/schemas.js';
import { asLink, hrefOf } from '../src/render/hrefs.js';
import { contentFromFiles } from '../src/render/files.js';
import { asText, isEmpty } from '../src/render/layout/elements.js';
import { missingOf, resolveWidget } from '../src/render/layout/bindings.js';
import { newWidget } from '../src/render/layout/index.js';
import { WIDGET_TYPES } from '../src/widgets/index.js';
import { itemFields, itemMeta, linkText } from '../src/editor/svelte/source-items.js';

const SCHEMA = {
  title: 'name',
  slug: 'slug',
  properties: [
    { key: 'slug', label: 'Slug', type: 'text', required: true },
    { key: 'name', label: 'Name', type: 'text', required: true },
    { key: 'url', label: 'Link', type: 'link', list: true },
  ],
};
const item = (url, n = 1) => ({ id: `itm-t00${n}`, slug: `a${n}`, name: `A${n}`, url });
const problems = (...urls) =>
  checkItems(
    urls.map((u, i) => item(u, i + 1)),
    SCHEMA,
  );

test('checkItems: a link property is a link object; tel:, #anchor, paths and a text pass as elsewhere', () => {
  assert.deepEqual(
    problems(
      { href: 'https://example.com/' },
      { href: 'tel:+31612345678' },
      { href: '#contact' },
      { href: '/about/' },
      { href: 'mailto:a@b.nl' },
      { page: 'pag-k3x9' },
      { item: { source: 'people', id: 'itm-k3x9' } },
      '', // no link
      undefined,
      '/behandelingen/acne/', // an old text: still valid
      'tel:+31612345678',
    ),
    [],
  );
  const [a, b, c, d] = problems(
    { href: 'javascript:alert(1)' },
    { page: 'pg-old1' },
    { page: 'pag-k3x9', href: '/x/' },
    5,
  ).map((p) => p.replace(/^item \d \(A\d\): "Link" /, ''));
  assert.match(a, /^must be a link: a link must be a web address/);
  assert.match(b, /^must be a link: "page" must be a page id/);
  assert.match(c, /^must be a link: one of "page"/);
  assert.match(d, /^must be a link: a link: \{ "page" \}/);
});

test('an old text link reads as { href }; no link is no link; ewcms check warns about a text', () => {
  assert.deepEqual(asLink('/a/'), { href: '/a/' });
  assert.deepEqual(asLink({ page: 'pag-k3x9' }), { page: 'pag-k3x9' });
  assert.equal(asLink(''), undefined);
  assert.equal(hrefOf({}, asLink('/a/')), '/a/');
  assert.equal(hrefOf({}, '/a/'), '/a/'); // as a bound value: the text itself, as before
  const content = contentFromFiles({
    'sources/things.json': {
      version: 1,
      items: [item('/a/', 1), item({ href: '/b/' }, 2), item('', 3), item('tel:1', 4)],
    },
    'sources/things.schema.json': SCHEMA,
  });
  assert.deepEqual(sourceWarnings(content), [
    'content/en/sources/things.json: item 1 (A1): "Link" is a text, a link is an object: write {"href":"/a/"}',
    'content/en/sources/things.json: item 4 (A4): "Link" is a text, a link is an object: write {"href":"tel:1"}',
  ]);
  assert.deepEqual(sourceWarnings(contentFromFiles({})), []);
});

test("bound to a Button: the item's link object (or an old text) is the link; no link hides it", () => {
  const t = WIDGET_TYPES.button;
  const widget = {
    ...newWidget('button', new Set()),
    config: { link: [{ property: 'url' }] },
  };
  const at = (url) => ({ item: item(url), source: 'things', ctx: {} });
  assert.deepEqual(resolveWidget(widget, t, at({ href: '/a/' })).config.link, { href: '/a/' });
  assert.equal(resolveWidget(widget, t, at('/a/')).config.link, '/a/');
  for (const [url, gone] of [
    [{ href: '/a/' }, false],
    ['/a/', false],
    ['', true],
    [undefined, true],
    [{ href: '' }, true],
  ])
    assert.equal(missingOf(widget, t, at(url)).all, gone, JSON.stringify(url));
  assert.equal(isEmpty({ href: '' }), true);
  assert.equal(isEmpty({ page: 'pag-k3x9' }), false);
  // shown as text (a text element reading a link property): its address
  assert.deepEqual(['/a/', { href: '/a/' }, { page: 'pag-k3x9' }, ''].map(asText), [
    '/a/',
    '/a/',
    '',
    '',
  ]);
});

test('editor: a link property is a link field of its own row; a new item has none; the list line shows its address', () => {
  const fields = itemFields('sources/things.json', item('/a/'), 0, SCHEMA);
  const url = fields.find((f) => f.key === 'url');
  assert.equal(url.type, 'link');
  assert.equal('placeholder' in url, false);
  assert.equal(
    itemFields('f', {}, 0, { properties: [{ ...SCHEMA.properties[2], width: 'half' }] })[0].half,
    false,
  );
  assert.equal(newItemOf(SCHEMA).url, '');
  assert.equal(itemMeta(item({ href: '/a/' }), SCHEMA), '/a/');
  assert.equal(itemMeta(item('/a/'), SCHEMA), '/a/');
  assert.equal(itemMeta(item(''), SCHEMA), 'a1');
  assert.deepEqual(
    [{ page: 'pag-k3x9' }, { item: { source: 'p', id: 'itm-k3x9' } }].map(linkText),
    ['pag-k3x9', 'itm-k3x9'],
  );
});

test('migration: wrap-source-links wraps the texts of link properties, only with --write', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'wrap-links-'));
  const dir = path.join(root, 'content/en/sources');
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'things.json');
  const items = [item('/a/', 1), item('', 2), item({ href: '/c/' }, 3), item('tel:+31', 4)];
  const json = (v) => JSON.stringify(v, null, 2) + '\n';
  writeFileSync(file, json({ version: 1, items }));
  writeFileSync(path.join(dir, 'things.schema.json'), json(SCHEMA));
  const run = (...args) =>
    execFileSync(process.execPath, ['scripts/wrap-source-links.mjs', '--root', root, ...args], {
      encoding: 'utf8',
    });
  try {
    assert.match(run(), /2 values to wrap \(a dry run/);
    assert.equal(readFileSync(file, 'utf8'), json({ version: 1, items })); // nothing written
    assert.match(run('--write'), /2 values wrapped/);
    const out = JSON.parse(readFileSync(file, 'utf8')).items.map((it) => it.url);
    assert.deepEqual(out, [{ href: '/a/' }, '', { href: '/c/' }, { href: 'tel:+31' }]);
    assert.match(run(), /0 values to wrap/); // again: nothing left
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
