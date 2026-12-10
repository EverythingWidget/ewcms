// What an empty SEO field in page settings says it falls back to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seoFallbacks } from '../src/editor/lib/seo-fallback.js';
import { routed } from './helpers/routed.mjs';

const text = (t) => ({ id: 'wdg-aaaa', type: 'text', body: [{ style: 'title', text: [{ t }] }] });
const page = (id, ...widgets) => ({
  version: 1,
  kind: 'page',
  id,
  sections: [{ id: 'sec-aaaa', widgets }],
});
const SITE = {
  version: 1,
  name: 'Mock',
  title: 'Mock Studio',
  description: 'The blurb',
  socialImage: 'site/og.jpg',
};

test('home falls back to the site title, a page to its heading, else to its name', () => {
  const files = routed({
    home: page('pag-home', text('Welcome')),
    about: page('pag-abou', text('About us')),
    'our-team': page('pag-team'),
    'site.json': SITE,
  });
  assert.equal(
    seoFallbacks(files, 'pages/pag-home.json').title,
    'Using the site’s title: “Mock Studio”',
  );
  assert.equal(
    seoFallbacks(files, 'pages/pag-abou.json').title,
    'Using the page’s heading: “About us”',
  );
  assert.equal(
    seoFallbacks(files, 'pages/pag-team.json').title,
    'Using the page’s name: “Our Team”',
  );
});

test('the description and image fall back to the site’s, or say there is none', () => {
  const withSite = routed({ about: page('pag-abou'), 'site.json': SITE });
  const f = seoFallbacks(withSite, 'pages/pag-abou.json');
  assert.equal(f.description, 'Using the site’s description (Site settings › SEO)');
  assert.deepEqual(f.image, {
    src: 'site/og.jpg',
    text: 'Using the site’s image (Site settings › SEO)',
  });
  const bare = routed({ about: page('pag-abou'), 'site.json': { version: 1, name: 'Mock' } });
  const none = seoFallbacks(bare, 'pages/pag-abou.json');
  assert.match(none.description, /^No description/);
  assert.deepEqual(none.image, { src: '', text: 'No image' });
});
