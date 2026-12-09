// A page's slug (SlugField.svelte, in Add page and page settings): typed whole; a slug with a
// [param] also picks its source. slugProblem (render/files.js) is the one check, for the editor
// and the server.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanSlug, slugProblem } from '../src/render/files.js';
import { cleanup, document, load, window } from './helpers/dom.mjs';

let SlugField;
let mount;
let unmount;
let flushSync;
before(
  async () =>
    ({ Component: SlugField, mount, unmount, flushSync } = await load('SlugField.svelte')),
);
after(cleanup);

const FILES = {
  'sources/people.json': { version: 1, items: [] },
  'sources/places.json': { version: 1, items: [] },
};
function field(props) {
  const target = document.createElement('div');
  document.body.append(target);
  const typed = [];
  const picked = [];
  const app = mount(SlugField, {
    target,
    props: {
      files: FILES,
      onvalue: (v) => typed.push(v),
      onsource: (v) => picked.push(v),
      ...props,
    },
  });
  flushSync();
  return { target, typed, picked, done: () => (unmount(app), target.remove()) };
}

test('a plain slug: the Slug field alone, its typing reported whole', () => {
  const f = field({ value: 'people/anna' });
  const labels = [...f.target.querySelectorAll('.tf__label, label')].map((l) =>
    l.textContent.trim(),
  );
  assert.ok(
    labels.some((l) => l.startsWith('Slug')),
    labels.join(),
  );
  assert.ok(!labels.some((l) => l.startsWith('Source')), labels.join());
  const input = f.target.querySelector('input');
  assert.equal(input.value, 'people/anna');
  input.value = 'people/[person]';
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  assert.deepEqual(f.typed, ['people/[person]']);
  f.done();
});

test("a [param] slug: the source picker next to it, with the site's sources", () => {
  const f = field({ value: 'people/[person]', source: 'places' });
  const labels = [...f.target.querySelectorAll('.tf__label, label')].map((l) =>
    l.textContent.trim(),
  );
  assert.ok(
    labels.some((l) => l.startsWith('Source')),
    labels.join(),
  );
  assert.match(f.target.textContent, /The list its \[param\] is looked up in/);
  f.done();
});

test('slugProblem: slashes and [params] fine; a [param] not first, once, last; unique; not reserved', () => {
  assert.equal(cleanSlug(' /people/anna/ '), 'people/anna');
  for (const ok of ['about', 'people/anna', 'people/[person]', 'a/[b]/[c]'])
    assert.equal(slugProblem(ok), '', ok);
  const bad = {
    '': /Type a slug/,
    'A b': /a-z, 0-9/,
    'people//x': /a-z, 0-9/,
    '[x]': /No \[param\] first/,
    'a/[b]/c': /Only \[param\] parts after/,
    'a/[b]/[b]': /only once/,
    'a/[B]': /param's name/,
    'media/x': /reserved/,
  };
  for (const [slug, re] of Object.entries(bad)) assert.match(slugProblem(slug), re, slug);
  assert.match(slugProblem('about', ['about']), /\/about\/ is taken/);
  assert.match(slugProblem('people/[who]', ['people/[person]']), /is the same URL/);
});
