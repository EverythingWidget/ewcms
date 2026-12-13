// Link and attribute safety in rendered pages (#140): image src/srcset/placeholder style are
// escaped and odd image values refused; social and credit links go through the safe-link check;
// meta.canonical is a path or https:// URL; one site base for canonical, sitemap and robots;
// the no-JS contact answer never links off the site.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { loadContent } from '../src/cli/content.mjs';
import { buildRoutes, sitemapXml } from '../src/render/routes.js';
import { img } from '../src/render/helpers.js';
import { phoneMenu } from '../src/render/shell/header.js';
import { checkItems } from '../src/render/schemas.js';
import { checkContent } from '../src/render/validate.js';
import { seoOf, siteBase } from '../src/render/seo.js';
import { newWidget, newSection, renderSections } from '../src/render/layout/index.js';
import { carouselClient, showSlide } from '../src/widgets/list/carousel-client.js';
import { handleContact } from '../src/functions/contact.js';
import { SITE_A, withImage } from './fixtures/index.mjs';

const base = loadContent(SITE_A);
const doc = (markup) => parseHTML(`<!doctype html><html><body>${markup}</body></html>`).document;
const HOSTILE = 'https://x.test/a.jpg"onerror="alert(1)';

test('img: a quote in src, srcset or the placeholder cannot add an attribute', () => {
  const ext = doc(img({}, HOSTILE)).querySelector('img');
  assert.equal(ext.getAttribute('src'), HOSTILE);
  assert.equal(ext.hasAttribute('onerror'), false);

  const src = 'media/a.jpg';
  const ctx = {
    media: {
      [src]: {
        src: 'a.jpg"onerror="alert(1)',
        srcset: [
          { url: 'a-400.jpg"onerror="alert(1)', w: 400 },
          { url: 'a-800.jpg', w: 800 },
        ],
        width: 800,
        height: 600,
        lqip: 'data:image/png;base64,AA" onerror="alert(1)',
      },
    },
    images: { [src]: { alt: 'A' } },
  };
  const local = doc(img(ctx, src)).querySelector('img');
  assert.equal(local.hasAttribute('onerror'), false);
  assert.equal(local.getAttribute('src'), 'a.jpg"onerror="alert(1)');
  assert.equal(local.getAttribute('srcset'), 'a-400.jpg"onerror="alert(1) 400w, a-800.jpg 800w');
  assert.equal(
    local.getAttribute('style'),
    'background-image:url(data:image/png;base64,AA" onerror="alert(1))',
  );
});

test('the content check refuses an image value with a quote, a space or <', () => {
  const schema = {
    version: 1,
    label: 'P',
    title: 'name',
    properties: [
      { key: 'name', label: 'Name', type: 'text' },
      { key: 'image', label: 'Image', type: 'image' },
    ],
  };
  for (const bad of [HOSTILE, 'https://x.test/a b.jpg', 'https://x.test/<a.jpg'])
    assert.equal(checkItems([{ id: 'a', name: 'A', image: bad }], schema).length, 1, bad);
  assert.deepEqual(checkItems([{ id: 'a', name: 'A', image: 'https://x.test/a.jpg' }], schema), []);
});

test('the content check refuses an Image widget src with a quote, a space or <', () => {
  const page = (src) => {
    const w = { ...newWidget('image'), src };
    return checkContent('pages/pag-home.json', {
      version: 1,
      kind: 'page',
      id: 'pag-home',
      sections: [newSection(new Set(), [w])],
    });
  };
  for (const bad of [HOSTILE, 'a.jpg"onerror="x', 'media/a b.jpg', 'media/<a.jpg']) {
    const problems = page(bad);
    assert.equal(problems.length, 1, bad + ' ' + JSON.stringify(problems));
    assert.match(problems[0], /widget 1 \(Image\): "src" must be an image path/);
  }
  for (const good of ['https://x.test/a.jpg', 'media/a.jpg', ''])
    assert.deepEqual(page(good), [], good);
});

test('social links: an unsafe URL renders as # and the content check reports it', () => {
  const content = {
    ...base,
    site: { ...base.site, social: [{ label: 'Bad', url: 'javascript:alert(1)' }] },
  };
  const ctx = { ...content, routes: buildRoutes(content).routes };
  const links = [...doc(phoneMenu(ctx)).querySelectorAll('.mmenu__foot a')];
  assert.equal(links.length, 1);
  assert.equal(links[0].getAttribute('href'), '#');
  const site = checkContent('site.json', content.site);
  assert.ok(
    site.some((p) => /^social 1: /.test(p)),
    JSON.stringify(site),
  );
  const ok = checkContent('site.json', base.site);
  assert.ok(!ok.some((p) => /^social/.test(p)), JSON.stringify(ok));
});

test('credit links: an unsafe source renders as # in the carousel, on slide change too, and the check reports it', () => {
  const content = withImage(base);
  const first = content.sources.people[0];
  const key = first.cover;
  assert.ok(content.images[key]?.credit, 'the fixture image has a credit');
  const bad = {
    ...content,
    images: {
      ...content.images,
      [key]: {
        ...content.images[key],
        credit: { ...content.images[key].credit, source: 'javascript:alert(1)' },
      },
    },
  };
  const { routes } = buildRoutes(bad);
  const page = routes.find((r) => r.path === '/about/');
  const ids = new Set();
  const w = newWidget('list', ids);
  const widget = {
    ...w,
    id: 'wdg-lsa01',
    source: { mode: 'all', from: 'people' },
    config: { ...w.config, columns: '1', template: 'preset:image', arrangement: 'carousel' },
  };
  const ctx = { ...bad, route: page, routes, curtains: {} };
  const html = renderSections(ctx, page, 'pages/pag-test.json', [newSection(ids, [widget])]);
  const car = doc(html).querySelector('[data-carousel]');
  assert.ok(car, 'a carousel is rendered');
  const credit = car.querySelector('[data-car-credit]');
  assert.equal(credit.getAttribute('href'), '#');
  const slide = car.querySelector('.car__slide');
  assert.equal(slide.dataset.creditUrl, '');
  // the client sets the link again on slide change, and checks it itself
  slide.dataset.creditUrl = 'javascript:alert(1)';
  carouselClient(car);
  showSlide(car, 0);
  assert.equal(credit.getAttribute('href'), '#');
  const problems = checkContent('images.json', { version: 1, images: bad.images });
  assert.ok(
    problems.some((p) => p.includes('credit "source"')),
    JSON.stringify(problems),
  );
});

test('meta.canonical: a path starting with / or an https:// URL; anything else is refused', () => {
  const check = (canonical) =>
    checkContent('pages/pag-home.json', {
      version: 1,
      kind: 'page',
      id: 'pag-home',
      sections: [],
      meta: { canonical },
    }).filter((p) => p.includes('canonical'));
  for (const bad of ['about-us', 'javascript:x', '//evil.example/x', 'http://example.com/'])
    assert.equal(check(bad).length, 1, bad);
  for (const good of ['/about/', 'https://example.com/about/', ''])
    assert.deepEqual(check(good), [], good);
});

test('site.url ending in /: one base for canonical and sitemap, and & in a path is escaped in <loc>', () => {
  const site = { ...base.site, url: 'https://ex.com/' };
  assert.equal(siteBase(site), 'https://ex.com');
  const { routes } = buildRoutes({ ...base, site });
  const home = routes.find((r) => r.path === '/');
  assert.equal(seoOf({ ...base, site }, home).url, 'https://ex.com/');
  const xml = sitemapXml(
    [
      { path: '/', noindex: false },
      { path: '/a&b/', noindex: false },
    ],
    site.url,
  );
  assert.match(xml, /<loc>https:\/\/ex\.com\/<\/loc>/);
  assert.match(xml, /<loc>https:\/\/ex\.com\/a&amp;b\/<\/loc>/);
  assert.doesNotMatch(xml, /ex\.com\/\//);
});

test('the no-JS answer page: _page=/\\evil.com links back to /', async () => {
  const res = await handleContact(
    new Request('https://example.com/api/contact', {
      method: 'POST',
      headers: { accept: 'text/html' },
      body: new URLSearchParams({ _page: '/\\evil.com', email: 'x' }),
    }),
    {},
  );
  const page = await res.text();
  const href = /<a [^>]*href="([^"]*)"/.exec(page)?.[1];
  assert.equal(href, '/');
});
