// A page's slug (SlugField.svelte, in Add page and page settings): typed whole; a slug with a
// [param] also picks its source. slugProblem (render/files.js) is the one check, for the editor
// and the server.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cleanSlug, slugProblem } from '../src/render/files.js';
import { cleanup, document, load, window } from './helpers/dom.mjs';
import { pageSlugProblem } from '../src/editor/lib/pages.js';

let SlugField;
let mount;
let unmount;
let flushSync;
before(
  async () =>
    ({ Component: SlugField, mount, unmount, flushSync } = await load('fields/SlugField.svelte')),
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
  const labels = [...f.target.querySelectorAll('.field__label, label')].map((l) =>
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
  const labels = [...f.target.querySelectorAll('.field__label, label')].map((l) =>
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

test('page settings: "Has its own page" shows for a page with pages under its slug, and off writes ownPage:false', async () => {
  const { Component: PageSlug, mount, unmount, flushSync } = await load('content/PageSlug.svelte');
  const { routed } = await import('./helpers/routed.mjs');
  const page = (id) => ({ version: 1, kind: 'page', id, sections: [] });
  const files = routed({
    home: page('pag-home'),
    photography: page('pag-phot'),
    'photography/people': page('pag-peop'),
    about: page('pag-abou'),
  });
  const sets = [];
  const live = {
    files,
    changed: () => false,
    store: { set: (file, ptr, value) => sets.push({ file, ptr, value }) },
  };
  const own = (file) => {
    const target = document.createElement('div');
    document.body.append(target);
    const app = mount(PageSlug, { target, props: { live, file, actions: {} } });
    flushSync();
    const label = [...target.querySelectorAll('.field__label')].find((l) =>
      /Has its own page/.test(l.textContent),
    );
    return { target, label, done: () => (unmount(app), target.remove()) };
  };
  const about = own('pages/pag-abou.json');
  assert.equal(about.label, undefined);
  about.done();
  const home = own('pages/pag-home.json');
  assert.equal(home.label, undefined);
  home.done();
  const phot = own('pages/pag-phot.json');
  assert.ok(phot.label);
  const input = phot.target.querySelector('input[type="checkbox"]');
  input.checked = false;
  input.dispatchEvent(new window.Event('change', { bubbles: true }));
  flushSync();
  assert.deepEqual(sets, [{ file: 'pages/pag-phot.json', ptr: '/ownPage', value: false }]);
  phot.done();
});

test('page settings: the slug is saved with an icon-only tick named Change slug', async () => {
  const { Component: PageSlug, mount, unmount, flushSync } = await load('content/PageSlug.svelte');
  const { routed } = await import('./helpers/routed.mjs');
  const page = (id) => ({ version: 1, kind: 'page', id, sections: [] });
  const files = routed({ home: page('pag-home'), about: page('pag-abou') });
  const ops = [];
  const live = { files, changed: () => false, store: { set() {} } };
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(PageSlug, {
    target,
    props: { live, file: 'pages/pag-abou.json', actions: { pagesOp: async (b) => (ops.push(b), {}) } },
  });
  flushSync();
  const button = target.querySelector('button[type="submit"]');
  assert.equal(button.getAttribute('aria-label'), 'Change slug');
  assert.equal(button.textContent.trim(), '');
  assert.ok(button.querySelector('.fa-check'), 'a tick');
  assert.equal(button.disabled, true, 'nothing typed: disabled as before');
  const input = target.querySelector('input');
  input.value = 'studio';
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  flushSync();
  assert.equal(button.disabled, false);
  button.closest('form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(ops, [{ op: 'slug', id: 'pag-abou', slug: 'studio' }]);
  unmount(app);
});

test('slug note or error: no note line when empty (no reserved space); shown when there is one', () => {
  const none = field({ value: 'about' });
  assert.equal(none.target.querySelector('.slug-field__note'), null);
  none.done();
  const noted = field({ value: 'people/[person]', note: 'One page per item: /people/[person]/' });
  assert.match(noted.target.querySelector('.slug-field__note').textContent, /One page per item/);
  noted.done();
  const err = field({ value: 'x', note: 'ignored', error: 'Slug already used' });
  const e = err.target.querySelector('.slug-field__note');
  assert.match(e.textContent, /Slug already used/);
  assert.match(e.getAttribute('class'), /\bis-error\b/);
  err.done();
});

test('pageSlugProblem: a language code first (only with more than one language), or a slug another page uses as its own', () => {
  const files = {
    'site.json': { version: 1, url: 'https://x.nl', lang: 'nl', languages: ['nl', 'en'] },
    'routes.json': { version: 1, routes: { '/': 'pag-home', '/over-ons/': 'pag-over', '/team-x/': 'pag-team' } },
    'lang/routes.json': { version: 1, slugs: { 'pag-team': 'team' } },
  };
  for (const slug of ['en', 'nl', 'en/extra'])
    assert.match(pageSlugProblem(slug, files), /is a language code: that language's URLs start with/, slug);
  assert.equal(pageSlugProblem('english', files), '');
  assert.equal(pageSlugProblem('team', files), '/team/ is taken');
  assert.equal(pageSlugProblem('team-x', files), '/team-x/ is taken');
  // the page itself: its own slug is no clash
  assert.equal(pageSlugProblem('team', files, ['pag-team']), '');
  // one language: "en" is a slug like any
  const one = { ...files, 'site.json': { version: 1, url: 'https://x.nl', lang: 'en' } };
  assert.equal(pageSlugProblem('en', one), '');
});

test('pageSlugProblem: the home page’s own slug is taken, though its URL is "/" for now', () => {
  const files = {
    'site.json': { version: 1, url: 'https://x.nl', lang: 'nl', languages: ['nl', 'en'] },
    'routes.json': { version: 1, routes: { '/': 'pag-home', '/over-ons/': 'pag-over' } },
    'lang/routes.json': { version: 1, slugs: { 'pag-home': 'begin' } },
  };
  assert.equal(pageSlugProblem('begin', files), '/begin/ is taken');
  assert.equal(pageSlugProblem('begin', files, ['pag-home']), '');
});
