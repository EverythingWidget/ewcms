import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRoutes } from '../../src/render/content/routes.js';
import { renderRoute } from '../../src/render/render.js';
import { contentFromFiles } from '../../src/render/content/files.js';
import { routed } from '../helpers/routed.mjs';
import {
  isPreviewTarget,
  PREVIEW_ROBOTS,
  previewHeaders,
  withoutTrackers,
} from '../../src/render/preview-build.js';

const GTM =
  '<script>(function(w,d,s,l,i){})(window,document,"script","dataLayer","GTM-ABC123");</script>';
const GA4 = '<script async src="https://www.googletagmanager.com/gtag/js?id=G-XYZ12345"></script>';
const ADS = "<script>gtag('config', 'AW-123456789');</script>";
const SALONIZED = '<script src="https://static-widget.salonized.com/loader.js"></script>';
const OWN = '<script>window.ownThing = 1;</script>';

const content = () =>
  contentFromFiles(
    routed({
      'site.json': {
        name: 'Site',
        url: 'https://example.com',
        title: 'Home',
        description: 'The site.',
        cookieBanner: true,
        customCode: {
          headEnd: { html: GTM + GA4 + OWN, needsConsent: false },
          bodyEnd: { html: ADS + SALONIZED + '<div id="keep"></div>', needsConsent: true },
        },
      },
      home: {},
    }),
  );

const rendered = (preview) => {
  const c = content();
  const route = buildRoutes(c).routes.find((r) => r.path === '/');
  const out = renderRoute(route, c, { preview });
  return out.head + out.body + out.customCode.bodyEnd;
};

const TRACKERS = ['GTM-ABC123', 'G-XYZ12345', 'AW-123456789', 'salonized.com'];

test('a preview page has noindex, no canonical and none of the trackers', () => {
  const html = rendered(true);
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(html, /rel="canonical"/);
  for (const id of TRACKERS) assert.ok(!html.includes(id), id);
  assert.ok(html.includes('window.ownThing'));
  assert.ok(html.includes('id="keep"'));
});

test('a production page keeps canonical, indexing and its trackers', () => {
  const html = rendered(false);
  assert.match(html, /<link rel="canonical" href="https:\/\/example\.com\/"/);
  assert.doesNotMatch(html, /content="noindex"/);
  assert.ok(html.includes('GTM-ABC123') && html.includes('G-XYZ12345'));
});

test('withoutTrackers keeps other code', () => {
  assert.equal(withoutTrackers(OWN + GTM + '<p>x</p>'), OWN + '<p>x</p>');
});

test('preview robots and headers block indexing and keep site headers', () => {
  assert.equal(PREVIEW_ROBOTS, 'User-agent: *\nDisallow: /\n');
  assert.doesNotMatch(PREVIEW_ROBOTS, /Sitemap/);
  assert.match(previewHeaders(''), /X-Robots-Tag: noindex/);
  const merged = previewHeaders('/assets/*\n  Cache-Control: max-age=1\n');
  assert.match(merged, /X-Robots-Tag: noindex/);
  assert.match(merged, /Cache-Control: max-age=1/);
});

test('preview target: flag, env, and Cloudflare Pages branches other than production', () => {
  assert.equal(isPreviewTarget({}, { preview: true }), true);
  assert.equal(isPreviewTarget({ EWCMS_PREVIEW: '1' }), true);
  assert.equal(isPreviewTarget({}), false);
  assert.equal(isPreviewTarget({ CF_PAGES: '1', CF_PAGES_BRANCH: 'main' }), false);
  assert.equal(isPreviewTarget({ CF_PAGES: '1', CF_PAGES_BRANCH: 'feature-x' }), true);
  assert.equal(
    isPreviewTarget({ CF_PAGES: '1', CF_PAGES_BRANCH: 'live', EWCMS_PRODUCTION_BRANCH: 'live' }),
    false,
  );
  assert.equal(isPreviewTarget({ CF_PAGES: '1', CF_PAGES_BRANCH: 'x', EWCMS_PREVIEW: '0' }), false);
});
