// Custom code: site snippets, raw insertion, preview omit, stored shape, row labels, leftover keys.
// The real builds (a $ sequence, Needs consent) are in custom-code-build.slow.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderRoute } from '../src/render/render.js';
import { buildRoutes } from '../src/render/routes.js';
import { contentFromFiles } from '../src/render/files.js';
import { checkContent } from '../src/render/validate.js';
import {
  SITE_SLOTS,
  SLOT_LABELS,
  slotValue,
  slotStored,
  slotRecord,
  customCodeMeta,
} from '../src/render/custom-code.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

const site = { name: 'Site', url: 'https://example.com', title: 'Home' };
const page = (more = {}) => ({ version: 1, kind: 'page', id: 'pag-cc01', ...more });
const content = (siteMore = {}, pages = {}) =>
  contentFromFiles({
    'site.json': { ...site, ...siteMore },
    'pages/pag-home.json': page({ id: 'pag-cc-home' }),
    'pages/pag-about.json': page({ id: 'pag-cc-about', ...pages.about }),
  });

const routeOf = (c, path) => buildRoutes(c).routes.find((r) => r.path === path);

// function replacer: a string replacement would treat $', $&, $$ in the snippet as commands
const shellOf = ({ head, body, customCode }) =>
  read('index.html')
    .replace('<!--ssr-head-->', () => head)
    .replace('<!--ssr-body-->', () => body)
    .replace('<!--custom-body-end-->', () => customCode?.bodyEnd ?? '');

const GA4 = `<!-- Google tag (gtag.js) -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-XXXXXXXX"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', 'G-XXXXXXXX');
</script>`;

test('slotStored always writes { html, needsConsent }; empty is omitted', () => {
  assert.deepEqual(slotStored('<x></x>', false), { html: '<x></x>', needsConsent: false });
  assert.deepEqual(slotStored('<x></x>', true), { html: '<x></x>', needsConsent: true });
  assert.equal(slotStored('  \n  ', true), undefined);
  assert.equal(slotStored(''), undefined);
  assert.equal(slotRecord(slotStored(GA4, true)).needsConsent, true);
});

test('slotValue is the site snippet for that slot, skipped when empty or editable', () => {
  const s = { customCode: { headEnd: slotStored('<site></site>'), bodyEnd: slotStored('<s-end></s-end>') } };
  assert.equal(slotValue(s, 'headEnd'), '<site></site>');
  assert.equal(slotValue(s, 'bodyEnd'), '<s-end></s-end>');
  assert.equal(slotValue(s, 'headEnd', { editable: true }), '');
});

test('customCodeMeta is always one line: Empty, or a label and a line count', () => {
  assert.equal(customCodeMeta(''), 'Empty');
  assert.equal(customCodeMeta('  \n  '), 'Empty');
  assert.equal(customCodeMeta(slotStored(GA4)), 'GA4 · 8 lines');
  assert.equal(customCodeMeta(slotStored(GA4, true)), 'GA4 · 8 lines · Needs consent');
  assert.equal(
    customCodeMeta({ html: '<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-XXXX"></iframe></noscript>', needsConsent: false }),
    'GTM · 1 line',
  );
  assert.equal(customCodeMeta({ html: "fbq('init', '123');\nfbq('track', 'PageView');", needsConsent: false }), 'Meta pixel · 2 lines');
  assert.equal(customCodeMeta({ html: '<div></div>\n<span></span>', needsConsent: false }), 'HTML · 2 lines');
  // a leftover plain string is not read as HTML
  assert.equal(customCodeMeta(GA4), 'Empty');
});

test('a site headEnd / bodyEnd appears unescaped in the right slot, only there', () => {
  const raw = '<script>if (a < b) {}</script>';
  const c = content({
    customCode: { headEnd: slotStored(raw), bodyEnd: slotStored('<e>end</e>') },
  });
  const out = renderRoute(routeOf(c, '/about/'), c);
  const html = shellOf(out);
  assert.match(out.head, /<script>if \(a < b\) \{\}<\/script>/);
  assert.doesNotMatch(out.head, /&lt;script&gt;/);
  assert.equal(out.customCode.bodyEnd, '<e>end</e>');
  assert.match(html, /<e>end<\/e>\s*<\/body>/);
  assert.doesNotMatch(out.body, /<e>end<\/e>/, 'bodyEnd is not inside ssr-body');
  assert.doesNotMatch(out.body, /data-custom-code/);
});

test('missing or empty keys emit nothing (no empty comments or wrappers)', () => {
  const c = content();
  const out = renderRoute(routeOf(c, '/'), c);
  const html = shellOf(out);
  assert.equal(out.customCode.bodyEnd, '');
  assert.doesNotMatch(html, /<!--custom-body-end-->/);
});

test('editable: true omits every custom-code slot', () => {
  const c = content({ customCode: { headEnd: slotStored('<s></s>'), bodyEnd: slotStored('<e></e>') } });
  const out = renderRoute(routeOf(c, '/about/'), c, { editable: true });
  assert.doesNotMatch(out.head, /<s><\/s>/);
  assert.equal(out.customCode.bodyEnd, '');
});

test('checkContent accepts { html, needsConsent } on known slots and rejects strings, empties, unknown slots, and page customCode', () => {
  const siteOk = (more) =>
    checkContent('site.json', { version: 1, name: 'S', url: 'https://x.com', ...more });
  assert.deepEqual(siteOk({}), []);
  assert.deepEqual(siteOk({ customCode: { headEnd: slotStored('<x></x>') } }), []);
  assert.deepEqual(siteOk({ customCode: { headEnd: slotStored('<x></x>', true) } }), []);
  assert.ok(siteOk({ customCode: { headEnd: '<x></x>' } }).some((m) => /must be \{ html, needsConsent \}, not a string/.test(m)));
  assert.ok(siteOk({ customCode: { headEnd: { html: '', needsConsent: false } } }).some((m) => /left out when empty/.test(m)));
  assert.ok(siteOk({ customCode: 'nope' }).some((m) => /must be an object/.test(m)));
  assert.ok(siteOk({ customCode: { foo: slotStored('x') } }).some((m) => /not a custom-code slot/.test(m)));
  assert.ok(siteOk({ customCode: { bodyStart: slotStored('<x></x>') } }).some((m) => /not a custom-code slot/.test(m)));

  const pageOk = (more) =>
    checkContent('pages/pag-about.json', { version: 1, kind: 'page', id: 'pag-cc01', ...more });
  assert.deepEqual(pageOk({}), []);
  const pageHits = pageOk({ customCode: { headEnd: slotStored('<x></x>') } });
  assert.ok(pageHits.some((m) => /must be left out: Custom code is site-wide/.test(m)));
});

test('index.html has the raw markers', () => {
  const shell = read('index.html');
  assert.match(shell, /<body>\s*<!--ssr-body-->\s*<!--custom-body-end-->\s*<\/body>/);
});

test('SITE_SLOTS are headEnd and bodyEnd; bodyStart and PAGE_SLOTS are gone', () => {
  assert.equal(SITE_SLOTS.join(','), 'headEnd,bodyEnd');
  assert.equal(SLOT_LABELS.headEnd, 'End of <head>');
  assert.equal(SLOT_LABELS.bodyEnd, 'End of <body>');
  assert.equal('head' in SLOT_LABELS, false);
  assert.equal('bodyStart' in SLOT_LABELS, false);
});

test('Custom code with an open comment, script, style or noscript fails the check with the slot name; balanced code passes (#150)', () => {
  const check = (slot, html) =>
    checkContent('site.json', {
      version: 1,
      name: 'S',
      url: 'https://x.com',
      customCode: { [slot]: slotStored(html) },
    }).join('\n');
  assert.equal(check('headEnd', GA4), '');
  assert.equal(check('bodyEnd', '<noscript><img src="a.gif"></noscript><style>a{}</style><!-- ok -->'), '');
  // a script's text may hold tags and comment marks: it is raw text up to its closing tag
  assert.equal(check('headEnd', '<script>var a = "<style><!--"; </script>'), '');
  assert.match(check('headEnd', '<!-- Google tag\n<script></script>'), /customCode\.headEnd\.html has an open comment/);
  assert.match(check('bodyEnd', '<script async src="https://x/gtag.js">'), /customCode\.bodyEnd\.html has an open <script>/);
  assert.match(check('headEnd', '<script async src="https://x/gtag.js"'), /unfinished <script tag/);
  assert.match(check('headEnd', '<style>a{}'), /open <style>/);
  assert.match(check('headEnd', '<noscript><img src="a.gif">'), /open <noscript>/);
  assert.match(check('headEnd', '<div></script>'), /closing <\/script> without its opening tag/);
});
