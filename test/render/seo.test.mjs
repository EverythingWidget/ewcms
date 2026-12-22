import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paramPage } from '../helpers/test-layout.mjs';
import { buildRoutes, sitemapXml } from '../../src/render/content/routes.js';
import { renderRoute } from '../../src/render/render.js';
import { contentFromFiles } from '../../src/render/content/files.js';
import { routed } from '../helpers/routed.mjs';
import { seoOf, seoWarnings, socialImage } from '../../src/render/seo.js';
import { checkContent } from '../../src/render/check/validate.js';

const site = {
  name: 'Site',
  url: 'https://example.com',
  title: 'Site home',
  description: 'The site.',
  socialImage: 'a/share.jpg',
};
const media = {
  'a/share.jpg': {
    width: 2000,
    height: 1000,
    src: '/media/a/share-960.webp',
    srcset: [{ url: '/media/a/share-960.webp', w: 960 }],
  },
};
const content = (files, more = {}) => ({
  ...contentFromFiles(routed({ 'site.json': { ...site, ...more }, ...files })),
  media,
  images: { 'a/share.jpg': { alt: 'A share' } },
});
const routeOf = (c, path) => buildRoutes(c).routes.find((r) => r.path === path);

test('titles: the site template around the page title; home in full', () => {
  const files = {
    home: {},
    about: {
      sections: [
        {
          id: 'sec-aaaa',
          widgets: [
            {
              id: 'wdg-aaaa',
              type: 'text',
              body: [{ style: 'title', text: [{ t: 'About me' }] }],
            },
          ],
        },
      ],
    },
    work: { meta: { title: 'My work' } },
  };
  assert.equal(routeOf(content(files), '/').title, 'Site home');
  assert.equal(routeOf(content(files), '/about/').title, 'About me | Site');
  const c = content(files, { titleTemplate: '{page} · {site}' });
  assert.equal(routeOf(c, '/work/').title, 'My work · Site');
});

test("home's title: its own, else Site settings' Home page title, else the site name (F08)", () => {
  const home = (meta, more) => routeOf(content({ home: { meta } }, more), '/').title;
  assert.equal(home({ title: 'Welcome' }), 'Welcome');
  assert.equal(home({}), 'Site home');
  assert.equal(home({}, { title: '' }), 'Site');
});

test('the default site Home has no title of its own: Site settings names it (F08)', async () => {
  const { readFileSync } = await import('node:fs');
  const page = JSON.parse(
    readFileSync(
      new URL('../../default-site/content/en/pages/pag-home.json', import.meta.url),
      'utf8',
    ),
  );
  assert.equal(page.meta?.title, undefined);
});

test('a page: its meta, else the site defaults; canonical override', () => {
  const c = content({
    a: {},
    b: {
      meta: { description: 'B.', socialImage: 'b.jpg', canonical: '/a/', noindex: true },
    },
  });
  const a = seoOf(c, routeOf(c, '/a/'));
  assert.equal(a.description, 'The site.');
  assert.equal(a.url, 'https://example.com/a/');
  assert.deepEqual(a.image, {
    url: 'https://example.com/media/a/share-960.webp',
    width: 960,
    height: 480,
    alt: 'A share',
  });
  assert.equal(a.noindex, false);
  const b = seoOf(c, routeOf(c, '/b/'));
  assert.equal(b.description, 'B.');
  assert.equal(b.url, 'https://example.com/a/');
  assert.equal(b.image.url, 'https://example.com/media/b.jpg');
  assert.equal(b.noindex, true);
  assert.doesNotMatch(sitemapXml(buildRoutes(c).routes, site.url), /\/b\//);
});

test('[param] pages: the item title, excerpt and cover, then the template meta', () => {
  const longBody = 'Long article body. '.repeat(200);
  const c = content({
    people: {},
    'people/[person]': {
      ...paramPage('people/[person]', 'people'),
      section: 'People',
      meta: { description: 'A person.', socialImage: 'p.jpg' },
    },
    'sources/people.json': {
      version: 1,
      items: [
        {
          id: 'noor',
          title: 'Noor',
          excerpt: '  Noor   is a\nphotographer.  ',
          body: longBody,
          images: ['n.jpg'],
        },
        { id: 'daan', title: 'Daan', body: longBody },
        { id: 'sam', title: 'Sam', excerpt: '   ', body: longBody },
      ],
    },
  });
  const { routes } = buildRoutes(c);
  const noor = routes.find((r) => r.path === '/people/noor/');
  assert.equal(noor.title, 'Noor | People | Site');
  assert.equal(noor.description, 'Noor is a photographer.');
  assert.equal(noor.image, 'n.jpg');
  assert.match(
    renderRoute(noor, c).head,
    /<meta name="description" content="Noor is a photographer\." \/>/,
  );
  const daan = routes.find((r) => r.path === '/people/daan/');
  assert.equal(daan.description, 'A person.');
  assert.equal(daan.image, 'p.jpg');
  const sam = routes.find((r) => r.path === '/people/sam/');
  assert.equal(sam.description, 'A person.');
  assert.deepEqual(
    seoWarnings(routes).filter((w) => w.includes('description is')),
    [],
  );

  const noMeta = content({
    people: {},
    'people/[person]': paramPage('people/[person]', 'people'),
    'sources/people.json': {
      version: 1,
      items: [{ id: 'daan', title: 'Daan', body: longBody }],
    },
  });
  assert.equal(routeOf(noMeta, '/people/daan/').description, 'The site.');

  const off = content({
    'people/[person]': paramPage('people/[person]', 'people', {}, { meta: { noindex: true } }),
    'sources/people.json': { version: 1, items: [{ id: 'noor', title: 'Noor' }] },
  });
  assert.equal(routeOf(off, '/people/noor/').noindex, true);
});

test('[param] fixed sub-pages and rich-text excerpts follow the same description order', () => {
  const longBody = 'Very long body text. '.repeat(200);
  const richExcerpt = [
    {
      style: 'paragraph',
      text: [
        { t: 'First ', marks: ['b'] },
        { t: 'part.', link: { href: 'https://example.com' } },
      ],
    },
    {
      style: 'paragraph',
      text: [{ t: '  Second   part.  ' }],
    },
  ];
  const c = content({
    people: {},
    'people/[person]': paramPage('people/[person]', 'people'),
    'people/[person]/extra': { meta: { description: 'Extra info.' } },
    'people/[person]/bare': {},
    'sources/people.json': {
      version: 1,
      items: [
        { id: 'noor', title: 'Noor', excerpt: richExcerpt, body: longBody },
        { id: 'daan', title: 'Daan', body: longBody },
      ],
    },
  });
  const { routes } = buildRoutes(c);
  const noor = routes.find((r) => r.path === '/people/noor/');
  assert.equal(noor.description, 'First part. Second part.');
  assert.match(
    renderRoute(noor, c).head,
    /<meta name="description" content="First part\. Second part\." \/>/,
  );
  assert.equal(routes.find((r) => r.path === '/people/noor/extra/').description, 'First part. Second part.');
  assert.equal(routes.find((r) => r.path === '/people/daan/extra/').description, 'Extra info.');
  assert.equal(routes.find((r) => r.path === '/people/daan/bare/').description, 'The site.');
  assert.deepEqual(
    seoWarnings(routes).filter((w) => w.includes('description is')),
    [],
  );
});

test('site robots "noindex": every page noindex, an empty sitemap', () => {
  const c = content({ home: {}, a: {} }, { robots: 'noindex' });
  const { routes } = buildRoutes(c);
  assert.ok(routes.every((r) => r.noindex));
  assert.doesNotMatch(sitemapXml(routes, site.url), /<url>/);
});

test('head: description, canonical, og, twitter card, robots, share image size; <html lang>', () => {
  const c = content({ home: {}, b: { meta: { noindex: true } } }, { lang: 'nl' });
  const { routes } = buildRoutes(c);
  const out = renderRoute(
    routes.find((r) => r.path === '/b/'),
    c,
  );
  assert.match(out.head, /<meta name="description" content="The site\." \/>/);
  assert.match(out.head, /<link rel="canonical" href="https:\/\/example\.com\/b\/" \/>/);
  assert.match(out.head, /<meta name="robots" content="noindex">/);
  assert.match(out.head, /og:image" content="https:\/\/example\.com\/media\/a\/share-960\.webp"/);
  assert.match(out.head, /og:image:width" content="960"[\s\S]*og:image:height" content="480"/);
  assert.match(out.head, /twitter:card" content="summary_large_image"/);
  assert.equal(out.lang, 'nl');
  const bare = content({ home: {} }, { socialImage: undefined });
  const home = renderRoute(buildRoutes(bare).routes[0], bare);
  assert.doesNotMatch(home.head, /og:image/);
  assert.match(home.head, /twitter:card" content="summary"/);
});

test('share image: R2 keys and full URLs', () => {
  const ctx = {
    site: { ...site, mediaUrl: 'https://photos.example.com/' },
    media: {},
    images: {
      'photos/x': { srcset: [{ key: 'photos/x-960.webp', w: 960 }], width: 960, height: 640 },
    },
  };
  assert.equal(socialImage(ctx, 'photos/x').url, 'https://photos.example.com/photos/x');
  assert.equal(
    socialImage(ctx, 'https://cdn.example.com/y.jpg').url,
    'https://cdn.example.com/y.jpg',
  );
  assert.equal(socialImage(ctx, ''), null);
});

test('warnings: indexable pages without a description, long titles and descriptions', () => {
  const long = 'x'.repeat(170);
  const c = content(
    {
      a: { meta: { title: 'T'.repeat(70) } },
      b: { meta: { description: long } },
      c: { meta: { description: long, noindex: true } },
    },
    { description: '' },
  );
  const w = seoWarnings(buildRoutes(c).routes).join('\n');
  assert.match(w, /\/a\/: no description/);
  assert.match(w, /\/a\/: title is \d+ characters/);
  assert.match(w, /\/b\/: description is 170 characters/);
  assert.doesNotMatch(w, /\/c\//);
});

test('validation: page meta and site defaults', () => {
  assert.deepEqual(
    checkContent('pages/pag-apage.json', {
      version: 1,
      kind: 'page',
      id: 'pag-t009',

      meta: { noindex: true, title: 'A' },
    }),
    [],
  );
  assert.deepEqual(
    checkContent('pages/pag-apage.json', {
      version: 1,
      kind: 'page',
      id: 'pag-t010',

      meta: { noindex: 'yes' },
    }),
    ['meta: "noindex" must be a boolean, not a string'],
  );
  const s = (more) => checkContent('site.json', { version: 1, name: 'S', url: 'https://example.com', ...more });
  assert.deepEqual(s({ robots: 'index', titleTemplate: '{page}', lang: 'en' }), []);
  assert.deepEqual(s({ robots: 'nofollow' }), ['"robots" must be "index" or "noindex"']);
});

test('a page title that already has the site name gets it once (F41)', async () => {
  const { fillTitle } = await import('../../src/render/seo.js');
  const site = { name: 'Unic Derma' };
  assert.equal(fillTitle(site, 'Uitstraling'), 'Uitstraling | Unic Derma');
  assert.equal(fillTitle(site, 'Uitstraling | Unic Derma'), 'Uitstraling | Unic Derma');
  const pre = { name: 'X', titleTemplate: '{site} – {page}' };
  assert.equal(fillTitle(pre, 'X – About'), 'X – About');
  assert.equal(fillTitle(pre, 'About'), 'X – About');
});
