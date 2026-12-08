// A source's "link" property (#5): a link object like every other link ({ page } | { item } |
// { href }); an old text reads as its href, `ewcms check` warns about it, '' is no link.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkItems, checkSources, newItemOf } from '../src/render/schemas.js';
import { asLink } from '../src/render/hrefs.js';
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

test('checkItems: a link property is a link object: tel:, #anchor and paths as { href }, a page or an item', () => {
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
    ),
    [],
  );
  const [a, b, c, d] = problems(
    { href: 'javascript:alert(1)' },
    { page: 'pg-old1' },
    { page: 'pag-k3x9', href: '/x/' },
    5,
  ).map((p) => p.replace(/^item \d \(A\d\): "Link" /, ''));
  assert.match(a, /^a link must be a web address/);
  assert.match(b, /^"page" must be a page id/);
  assert.match(c, /^one of "page"/);
  assert.match(d, /^a link: \{ "page" \}/);
});

test('a link is a link object; no link is no link', () => {
  assert.deepEqual(asLink({ page: 'pag-k3x9' }), { page: 'pag-k3x9' });
  assert.equal(asLink(''), undefined);
  assert.equal(asLink(null), undefined);
  const content = contentFromFiles({
    'sources/things.json': {
      version: 1,
      items: [item({ href: '/b/' }, 2), item('', 3)],
    },
    'sources/things.schema.json': SCHEMA,
  });
  assert.deepEqual(checkSources(content), []);
});

test("bound to a Button: the item's link object is the link; no link hides it", () => {
  const t = WIDGET_TYPES.button;
  const widget = {
    ...newWidget('button', new Set()),
    config: { link: [{ property: 'url' }] },
  };
  const at = (url) => ({ item: item(url), source: 'things', ctx: {} });
  assert.deepEqual(resolveWidget(widget, t, at({ href: '/a/' })).config.link, { href: '/a/' });
  for (const [url, gone] of [
    [{ href: '/a/' }, false],
    ['', true],
    [undefined, true],
    [{ href: '' }, true],
  ])
    assert.equal(missingOf(widget, t, at(url)).all, gone, JSON.stringify(url));
  assert.equal(isEmpty({ href: '' }), true);
  assert.equal(isEmpty({ page: 'pag-k3x9' }), false);
  // shown as text (a text element reading a link property): its address
  assert.deepEqual([{ href: '/a/' }, { page: 'pag-k3x9' }, ''].map(asText), ['/a/', '', '']);
});

test('editor: a link property is a link field of its own row; a new item has none; the list line shows its address', () => {
  const fields = itemFields('sources/things.json', item({ href: '/a/' }), 0, SCHEMA);
  const url = fields.find((f) => f.key === 'url');
  assert.equal(url.type, 'link');
  assert.equal('placeholder' in url, false);
  assert.equal(
    itemFields('f', {}, 0, { properties: [{ ...SCHEMA.properties[2], width: 'half' }] })[0].half,
    false,
  );
  assert.equal(newItemOf(SCHEMA).url, '');
  assert.equal(itemMeta(item({ href: '/a/' }), SCHEMA), '/a/');
  assert.equal(itemMeta(item(''), SCHEMA), 'a1');
  assert.deepEqual(
    [{ page: 'pag-k3x9' }, { item: { source: 'p', id: 'itm-k3x9' } }].map(linkText),
    ['pag-k3x9', 'itm-k3x9'],
  );
});
