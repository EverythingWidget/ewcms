import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderRoute } from '../../src/render/render.js';
import { buildRoutes } from '../../src/render/content/routes.js';
import { contentFromFiles } from '../../src/render/content/files.js';
import { checkContent } from '../../src/render/check/validate.js';
import {
  codeLocationValue,
  codeLocationStored,
  codeLocationRecord,
  customCodeMeta,
} from '../../src/render/custom-code.js';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

const site = { name: 'Site', url: 'https://example.com', title: 'Home' };
const page = (more = {}) => ({ version: 1, kind: 'page', id: 'pag-cc01', ...more });
const content = (siteMore = {}, pages = {}) =>
  contentFromFiles({
    'site.json': { ...site, ...siteMore },
    'pages/pag-home.json': page({ id: 'pag-cc-home' }),
    'pages/pag-about.json': page({ id: 'pag-cc-about', ...pages.about }),
  });

const routeOf = (c, path) => buildRoutes(c).routes.find((r) => r.path === path);

const shellOf = ({ head, body, customCode }) =>
  read('src/render/shell/index.html')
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

test('codeLocationStored always writes { html, needsConsent }; empty is omitted', () => {
  assert.deepEqual(codeLocationStored('<x></x>', false), { html: '<x></x>', needsConsent: false });
  assert.deepEqual(codeLocationStored('<x></x>', true), { html: '<x></x>', needsConsent: true });
  assert.equal(codeLocationStored('  \n  ', true), undefined);
  assert.equal(codeLocationStored(''), undefined);
  assert.equal(codeLocationRecord(codeLocationStored(GA4, true)).needsConsent, true);
});

test('codeLocationValue is the site snippet for that code location, skipped when empty or editable', () => {
  const s = { customCode: { headEnd: codeLocationStored('<site></site>'), bodyEnd: codeLocationStored('<s-end></s-end>') } };
  assert.equal(codeLocationValue(s, 'headEnd'), '<site></site>');
  assert.equal(codeLocationValue(s, 'bodyEnd'), '<s-end></s-end>');
  assert.equal(codeLocationValue(s, 'headEnd', { editable: true }), '');
});

test('customCodeMeta is always one line: Empty, or a label and a line count', () => {
  assert.equal(customCodeMeta(''), 'Empty');
  assert.equal(customCodeMeta('  \n  '), 'Empty');
  assert.equal(customCodeMeta(codeLocationStored(GA4)), 'GA4 · 8 lines');
  assert.equal(customCodeMeta(codeLocationStored(GA4, true)), 'GA4 · 8 lines · Needs consent');
  assert.equal(
    customCodeMeta({ html: '<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-XXXX"></iframe></noscript>', needsConsent: false }),
    'GTM · 1 line',
  );
  assert.equal(customCodeMeta({ html: "fbq('init', '123');\nfbq('track', 'PageView');", needsConsent: false }), 'Meta pixel · 2 lines');
  assert.equal(customCodeMeta({ html: '<div></div>\n<span></span>', needsConsent: false }), 'HTML · 2 lines');
  assert.equal(customCodeMeta(GA4), 'Empty');
  assert.equal(codeLocationRecord({ html: GA4, needsConsent: true }).needsConsent, true);
  assert.equal(codeLocationRecord(GA4).html, '');
});

test('a site headEnd / bodyEnd appears unescaped in the right code location, only there', () => {
  const raw = '<script>if (a < b) {}</script>';
  const c = content({
    customCode: { headEnd: codeLocationStored(raw), bodyEnd: codeLocationStored('<e>end</e>') },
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

test('editable: true omits every custom-code location', () => {
  const c = content({ customCode: { headEnd: codeLocationStored('<s></s>'), bodyEnd: codeLocationStored('<e></e>') } });
  const out = renderRoute(routeOf(c, '/about/'), c, { editable: true });
  assert.doesNotMatch(out.head, /<s><\/s>/);
  assert.equal(out.customCode.bodyEnd, '');
});

test('checkContent accepts { html, needsConsent } on known code locations and rejects strings, empties, unknown locations, and page customCode', () => {
  const siteOk = (more) =>
    checkContent('site.json', { version: 1, name: 'S', url: 'https://x.com', ...more });
  assert.deepEqual(siteOk({}), []);
  assert.deepEqual(siteOk({ customCode: { headEnd: codeLocationStored('<x></x>') } }), []);
  assert.deepEqual(siteOk({ customCode: { headEnd: codeLocationStored('<x></x>', true) } }), []);
  assert.ok(siteOk({ customCode: { headEnd: '<x></x>' } }).some((m) => /must be \{ html, needsConsent \}, not a string/.test(m)));
  assert.ok(siteOk({ customCode: { headEnd: { html: '', needsConsent: false } } }).some((m) => /left out when empty/.test(m)));
  assert.ok(siteOk({ customCode: 'nope' }).some((m) => /must be an object/.test(m)));
  assert.ok(siteOk({ customCode: { foo: codeLocationStored('x') } }).some((m) => /not a custom-code location/.test(m)));
  assert.ok(siteOk({ customCode: { bodyStart: codeLocationStored('<x></x>') } }).some((m) => /not a custom-code location/.test(m)));

  const pageOk = (more) =>
    checkContent('pages/pag-about.json', { version: 1, kind: 'page', id: 'pag-cc01', ...more });
  assert.deepEqual(pageOk({}), []);
  const pageHits = pageOk({ customCode: { headEnd: codeLocationStored('<x></x>') } });
  assert.ok(pageHits.some((m) => /must be left out: Custom code is site-wide/.test(m)));
});

test('index.html has the raw markers', () => {
  const shell = read('src/render/shell/index.html');
  assert.match(shell, /<body>\s*<!--ssr-body-->\s*<!--custom-body-end-->\s*<\/body>/);
});

test('Custom code with an open comment, script, style or noscript fails the check with the code location name; balanced code passes (#150)', () => {
  const check = (codeLocation, html) =>
    checkContent('site.json', {
      version: 1,
      name: 'S',
      url: 'https://x.com',
      customCode: { [codeLocation]: codeLocationStored(html) },
    }).join('\n');
  assert.equal(check('headEnd', GA4), '');
  assert.equal(check('bodyEnd', '<noscript><img src="a.gif"></noscript><style>a{}</style><!-- ok -->'), '');
  assert.equal(check('headEnd', '<script>var a = "<style><!--"; </script>'), '');
  assert.match(check('headEnd', '<!-- Google tag\n<script></script>'), /customCode\.headEnd\.html has an open comment/);
  assert.match(check('bodyEnd', '<script async src="https://x/gtag.js">'), /customCode\.bodyEnd\.html has an open <script>/);
  assert.match(check('headEnd', '<script async src="https://x/gtag.js"'), /unfinished <script tag/);
  assert.match(check('headEnd', '<style>a{}'), /open <style>/);
  assert.match(check('headEnd', '<noscript><img src="a.gif">'), /open <noscript>/);
  assert.match(check('headEnd', '<div></script>'), /closing <\/script> without its opening tag/);
});
