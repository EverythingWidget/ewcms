// Custom code: site snippets, raw insertion, preview omit, stored shape, row labels,
// leftover keys, and a real build of $ sequences and Needs consent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  readFileSync,
  readdirSync,
  mkdtempSync,
  cpSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { parseHTML } from 'linkedom';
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
import { CONSENT_CODE_ID } from '../src/render/consent.js';
import { initConsent, resetConsent } from '../src/client/consent.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

const site = { name: 'Site', url: 'https://example.com', title: 'Home' };
const page = (more = {}) => ({ version: 1, kind: 'page', id: 'pag-cc01', ...more });
const content = (siteMore = {}, pages = {}) =>
  contentFromFiles({
    'site.json': { ...site, ...siteMore },
    'pages/index.json': page({ id: 'pag-cc-home' }),
    'pages/about/index.json': page({ id: 'pag-cc-about', ...pages.about }),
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

test('checkContent accepts { html, needsConsent } on known slots and rejects strings, empties, head, and page customCode', () => {
  const siteOk = (more) =>
    checkContent('site.json', { version: 1, name: 'S', url: 'https://x.com', ...more });
  assert.deepEqual(siteOk({}), []);
  assert.deepEqual(siteOk({ customCode: { headEnd: slotStored('<x></x>') } }), []);
  assert.deepEqual(siteOk({ customCode: { headEnd: slotStored('<x></x>', true) } }), []);
  assert.ok(siteOk({ customCode: { headEnd: '<x></x>' } }).some((m) => /must be \{ html, needsConsent \}, not a string/.test(m)));
  assert.ok(siteOk({ customCode: { headEnd: { html: '', needsConsent: false } } }).some((m) => /left out when empty/.test(m)));
  assert.ok(siteOk({ customCode: 'nope' }).some((m) => /must be an object/.test(m)));
  assert.ok(siteOk({ customCode: { foo: slotStored('x') } }).some((m) => /not a custom-code slot/.test(m)));
  assert.ok(siteOk({ customCode: { head: slotStored('<x></x>') } }).some((m) => /head is gone: it is "headEnd"/.test(m)));
  assert.ok(siteOk({ customCode: { bodyStart: slotStored('<x></x>') } }).some((m) => /not a custom-code slot/.test(m)));

  const pageOk = (more) =>
    checkContent('pages/about/index.json', { version: 1, kind: 'page', id: 'pag-cc01', ...more });
  assert.deepEqual(pageOk({}), []);
  const pageHits = pageOk({ customCode: { headEnd: slotStored('<x></x>') } });
  assert.ok(pageHits.some((m) => /must be left out: Custom code is site-wide/.test(m)));
});

test('index.html has the raw markers', () => {
  const shell = read('index.html');
  assert.match(shell, /<body>\s*<!--ssr-body-->\s*<!--custom-body-end-->\s*<\/body>/);
});

test("a real build leaves $', $& and $$ in Custom code as written", () => {
  const head = "<script>window.price='$'+1; window.ref='$&';</script>";
  const bodyEnd = '<script>var cur="US$$";</script>';
  const dir = mkdtempSync(path.join(tmpdir(), 'ewcms-cc-dollar-'));
  try {
    const src = fileURLToPath(new URL('../default-site', import.meta.url));
    cpSync(src, dir, {
      recursive: true,
      filter: (p) => !/[\\/](dist|node_modules|\.generated)([\\/]|$)/.test(p),
    });
    const siteFile = path.join(dir, 'content/site.json');
    const siteJson = JSON.parse(readFileSync(siteFile, 'utf8'));
    siteJson.customCode = { headEnd: slotStored(head), bodyEnd: slotStored(bodyEnd) };
    writeFileSync(siteFile, `${JSON.stringify(siteJson, null, 2)}\n`);
    execFileSync(
      process.execPath,
      [path.join(root, 'bin/ewcms.mjs'), 'build', '--root', dir, '--no-photos'],
      {
        env: { ...process.env, EWCMS_ENGINE: root },
        cwd: dir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    const html = readFileSync(path.join(dir, 'dist/index.html'), 'utf8');
    assert.ok(html.includes(head), 'headEnd snippet is in the built HTML exactly');
    assert.ok(html.includes(bodyEnd), 'bodyEnd snippet is in the built HTML exactly');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the editor write path stores { html, needsConsent }; a build keeps a gated snippet in the blob until Accept', () => {
  const snippet = '<meta name="ew-gated" content="1">';
  const stored = slotStored(snippet, true);
  assert.deepEqual(stored, { html: snippet, needsConsent: true });

  const dir = mkdtempSync(path.join(tmpdir(), 'ewcms-cc-consent-'));
  try {
    const src = fileURLToPath(new URL('../default-site', import.meta.url));
    cpSync(src, dir, {
      recursive: true,
      filter: (p) => !/[\\/](dist|node_modules|\.generated)([\\/]|$)/.test(p),
    });
    const siteFile = path.join(dir, 'content/site.json');
    const siteJson = JSON.parse(readFileSync(siteFile, 'utf8'));
    siteJson.cookieBanner = true;
    siteJson.customCode = { headEnd: stored };
    writeFileSync(siteFile, `${JSON.stringify(siteJson, null, 2)}\n`);
    execFileSync(
      process.execPath,
      [path.join(root, 'bin/ewcms.mjs'), 'build', '--root', dir, '--no-photos'],
      {
        env: { ...process.env, EWCMS_ENGINE: root },
        cwd: dir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    const html = readFileSync(path.join(dir, 'dist/index.html'), 'utf8');
    assert.match(html, new RegExp(`id="${CONSENT_CODE_ID}"`));
    const { document } = parseHTML(html);
    const blob = document.getElementById(CONSENT_CODE_ID);
    assert.ok(blob, 'gated JSON blob is on the page');
    assert.equal(JSON.parse(blob.textContent).headEnd, snippet);
    assert.equal(document.querySelector('meta[name="ew-gated"]'), null);
    assert.ok(document.querySelector('[data-consent-settings]'), 'Cookie settings is in the footer');
    assert.ok(document.getElementById('ewcms-consent'));

    const store = {
      map: new Map(),
      getItem(k) {
        return this.map.has(k) ? this.map.get(k) : null;
      },
      setItem(k, v) {
        this.map.set(k, String(v));
      },
    };
    resetConsent();
    const start = initConsent({ doc: document, store });
    assert.equal(start.choice, '');
    assert.equal(document.getElementById('ewcms-consent').hidden, false);
    document.querySelector('[data-consent="accept"]').dispatchEvent(
      new document.defaultView.Event('click', { bubbles: true }),
    );
    assert.ok(document.querySelector('meta[name="ew-gated"]'), 'Accept injects the gated snippet');
    assert.equal(document.getElementById('ewcms-consent').hidden, true);
    document.querySelector('[data-consent-settings]').dispatchEvent(
      new document.defaultView.Event('click', { bubbles: true }),
    );
    assert.equal(document.getElementById('ewcms-consent').hidden, false, 'Cookie settings reopens the banner');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('SITE_SLOTS are headEnd and bodyEnd; bodyStart and PAGE_SLOTS are gone', () => {
  assert.equal(SITE_SLOTS.join(','), 'headEnd,bodyEnd');
  assert.equal(SLOT_LABELS.headEnd, 'End of <head>');
  assert.equal(SLOT_LABELS.bodyEnd, 'End of <body>');
  assert.equal('head' in SLOT_LABELS, false);
  assert.equal('bodyStart' in SLOT_LABELS, false);
});

test('bodyStart is gone: no Start of <body> slot in src, the plugin, the shell, or the docs', () => {
  const skipDir = new Set(['node_modules', '.generated', '.git', 'dist', 'coverage', 'sandbox']);
  const hits = [];
  const needle = /bodyStart|custom-body-start|Start of <body>|Start of &lt;body&gt;/;
  const consider = (rel, s) => {
    if (needle.test(s)) hits.push(rel);
  };
  const walk = (dir, rel) => {
    for (const n of readdirSync(dir, { withFileTypes: true })) {
      if (skipDir.has(n.name)) continue;
      const p = `${dir}/${n.name}`;
      const r = rel ? `${rel}/${n.name}` : n.name;
      if (n.isDirectory()) walk(p, r);
      else if (/\.(js|mjs|svelte|scss|html|md|json)$/.test(n.name)) consider(r, readFileSync(p, 'utf8'));
    }
  };
  walk(`${root}/src`, 'src');
  for (const f of ['index.html', 'README.md', 'CHANGELOG.md']) consider(f, read(f));
  walk(`${root}/docs`, 'docs');
  assert.deepEqual(hits, [], hits.join(', '));
});
