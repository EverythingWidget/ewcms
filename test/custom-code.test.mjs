// Custom code: site and page snippets, raw insertion, preview omit, full-load rule, row labels,
// and the editor building blocks (ListItemRow + SettingsPopup + CodeEditor).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, cpSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { renderRoute } from '../src/render/render.js';
import { buildRoutes } from '../src/render/routes.js';
import { contentFromFiles } from '../src/render/files.js';
import { checkContent } from '../src/render/validate.js';
import {
  SITE_SLOTS,
  PAGE_SLOTS,
  SLOT_LABELS,
  slotValue,
  hasPageCustomCode,
  mustFullLoad,
  customCodeMeta,
} from '../src/render/custom-code.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

const site = { name: 'Site', url: 'https://example.com', title: 'Home' };
const page = (more = {}) => ({ version: 1, kind: 'page', id: 'pg-cc01', ...more });
const content = (siteMore = {}, pages = {}) =>
  contentFromFiles({
    'site.json': { ...site, ...siteMore },
    'pages/index.json': page({ id: 'pg-cc-home' }),
    'pages/about/index.json': page({ id: 'pg-cc-about', ...pages.about }),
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

test('slotValue concatenates site then page, skips empties, and omits when editable', () => {
  const s = { customCode: { head: '<site></site>', bodyEnd: '<s-end></s-end>' } };
  const p = { customCode: { head: '<page></page>', bodyEnd: '' } };
  assert.equal(slotValue(s, p, 'head'), '<site></site><page></page>');
  assert.equal(slotValue(s, p, 'bodyEnd'), '<s-end></s-end>');
  assert.equal(slotValue(s, p, 'head', { editable: true }), '');
});

test('hasPageCustomCode is true only for a non-empty page head or bodyEnd', () => {
  assert.equal(hasPageCustomCode(undefined), false);
  assert.equal(hasPageCustomCode({}), false);
  assert.equal(hasPageCustomCode({ customCode: { head: '' } }), false);
  assert.equal(hasPageCustomCode({ customCode: { head: '<x></x>' } }), true);
  assert.equal(hasPageCustomCode({ customCode: { foo: '<x></x>' } }), false);
});

test('mustFullLoad is true if the current or incoming view has data-custom-code', () => {
  const el = (flag) => {
    const n = { hasAttribute: (n) => n === 'data-custom-code' && flag };
    return n;
  };
  assert.equal(mustFullLoad(false, false), false);
  assert.equal(mustFullLoad(true, false), true);
  assert.equal(mustFullLoad(false, true), true);
  assert.equal(mustFullLoad(el(false), el(false)), false);
  assert.equal(mustFullLoad(el(true), el(false)), true);
  assert.equal(mustFullLoad(el(false), el(true)), true);
});

test('customCodeMeta is always one line: Empty, or a label and a line count', () => {
  assert.equal(customCodeMeta(''), 'Empty');
  assert.equal(customCodeMeta('  \n  '), 'Empty');
  assert.equal(customCodeMeta(GA4), 'GA4 · 8 lines');
  assert.equal(
    customCodeMeta('<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-XXXX"></iframe></noscript>'),
    'GTM · 1 line',
  );
  assert.equal(customCodeMeta("fbq('init', '123');\nfbq('track', 'PageView');"), 'Meta pixel · 2 lines');
  assert.equal(customCodeMeta('<div></div>\n<span></span>'), 'HTML · 2 lines');
});

test('a site head / bodyEnd string appears unescaped in the right slot, only there', () => {
  const raw = '<script>if (a < b) {}</script>';
  const c = content({ customCode: { head: raw, bodyEnd: '<e>end</e>' } });
  const out = renderRoute(routeOf(c, '/about/'), c);
  const html = shellOf(out);
  assert.match(out.head, /<script>if \(a < b\) \{\}<\/script>/);
  assert.doesNotMatch(out.head, /&lt;script&gt;/);
  assert.equal(out.customCode.bodyEnd, '<e>end</e>');
  assert.match(html, /<e>end<\/e>\s*<\/body>/);
  assert.doesNotMatch(out.body, /<e>end<\/e>/, 'bodyEnd is not inside ssr-body');
  assert.doesNotMatch(out.body, /data-custom-code/, 'site-only code does not flag the page');
});

test("a page's head / bodyEnd appear only on that page, after the site's code in the same slot", () => {
  const c = content(
    { customCode: { head: '<!--site-h-->', bodyEnd: '<!--site-e-->' } },
    { about: { customCode: { head: '<!--page-h-->', bodyEnd: '<!--page-e-->' } } },
  );
  const about = renderRoute(routeOf(c, '/about/'), c);
  const home = renderRoute(routeOf(c, '/'), c);
  assert.match(about.head, /<!--site-h--><!--page-h-->/);
  assert.equal(about.customCode.bodyEnd, '<!--site-e--><!--page-e-->');
  assert.match(about.body, /data-custom-code/);
  assert.doesNotMatch(home.head, /<!--page-h-->/);
  assert.equal(home.customCode.bodyEnd, '<!--site-e-->');
  assert.doesNotMatch(home.body, /data-custom-code/);
});

test('missing or empty keys emit nothing (no empty comments or wrappers)', () => {
  const c = content();
  const out = renderRoute(routeOf(c, '/'), c);
  const html = shellOf(out);
  assert.equal(out.customCode.bodyEnd, '');
  assert.doesNotMatch(html, /<!--custom-body-end-->/);
  assert.doesNotMatch(out.body, /data-custom-code/);
});

test('editable: true omits every custom-code slot and the data-custom-code flag', () => {
  const c = content(
    { customCode: { head: '<s></s>', bodyEnd: '<e></e>' } },
    { about: { customCode: { head: '<p></p>', bodyEnd: '<pe></pe>' } } },
  );
  const out = renderRoute(routeOf(c, '/about/'), c, { editable: true });
  assert.doesNotMatch(out.head, /<s><\/s>|<p><\/p>/);
  assert.equal(out.customCode.bodyEnd, '');
  assert.doesNotMatch(out.body, /data-custom-code/);
});

test('checkContent accepts known customCode keys and rejects empty, wrong, or dropped keys', () => {
  const siteOk = (more) =>
    checkContent('site.json', { version: 1, name: 'S', url: 'https://x.com', ...more });
  assert.deepEqual(siteOk({}), []);
  assert.deepEqual(siteOk({ customCode: { head: '<x></x>' } }), []);
  assert.ok(siteOk({ customCode: { head: '' } }).some((m) => /left out when empty/.test(m)));
  assert.ok(siteOk({ customCode: 'nope' }).some((m) => /must be an object/.test(m)));
  assert.ok(
    siteOk({ customCode: { foo: 'x' } }).some((m) => /not a custom-code slot/.test(m)),
  );

  const pageOk = (more) =>
    checkContent('pages/about/index.json', { version: 1, kind: 'page', id: 'pg-cc01', ...more });
  assert.deepEqual(pageOk({}), []);
  assert.deepEqual(pageOk({ customCode: { head: '<x></x>', bodyEnd: '<e></e>' } }), []);
  assert.ok(
    pageOk({ customCode: { bodyStart: '<x></x>' } }).some((m) => /not a custom-code slot/.test(m)),
  );
  assert.ok(
    siteOk({ customCode: { bodyStart: '<x></x>' } }).some((m) => /not a custom-code slot/.test(m)),
  );
});

test('the router uses mustFullLoad; index.html has the raw markers', () => {
  const router = read('src/client/router.js');
  assert.match(router, /import \{ mustFullLoad \} from '\.\.\/render\/custom-code\.js'/);
  assert.match(router, /mustFullLoad\(oldView, page\.incoming\)/);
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
    siteJson.customCode = { head, bodyEnd };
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
    assert.ok(html.includes(head), 'head snippet is in the built HTML exactly');
    assert.ok(html.includes(bodyEnd), 'bodyEnd snippet is in the built HTML exactly');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('editor: slots are ListItemRows; the pop-up is a SettingsPopup; CodeEditor is the only prism import', () => {
  const slots = read('src/editor/svelte/CustomCodeSlots.svelte');
  assert.match(slots, /<ListItemRow\b/);
  assert.match(slots, /<SettingsPopup[\s\S]*tone="section"/);
  assert.match(slots, /showLocate=\{false\}/);
  assert.match(slots, /<CodeEditor\b/);
  assert.match(slots, /customCodeMeta/);
  assert.match(slots, /--c-code-row/);
  assert.match(slots, /--c-lirow-sel/);
  assert.doesNotMatch(slots, /<textarea\b/);
  assert.match(read('src/editor/svelte/SiteSettingsPanel.svelte'), /<CustomCodeSlots[\s\S]*slots=\{SITE_SLOTS\}/);
  assert.match(read('src/editor/svelte/SeoSection.svelte'), /<CustomCodeSlots[\s\S]*slots=\{PAGE_SLOTS\}/);
  assert.equal(SITE_SLOTS.join(','), 'head,bodyEnd');
  assert.equal(PAGE_SLOTS.join(','), 'head,bodyEnd');
  assert.equal(SLOT_LABELS.head, 'End of <head>');
  assert.equal(SLOT_LABELS.bodyEnd, 'End of <body>');
  assert.equal('bodyStart' in SLOT_LABELS, false);

  const editorDir = `${root}/src/editor`;
  const walk = (dir, out = []) => {
    for (const n of readdirSync(dir, { withFileTypes: true })) {
      const p = `${dir}/${n.name}`;
      if (n.isDirectory()) walk(p, out);
      else if (/\.(svelte|js|scss)$/.test(n.name)) out.push(p);
    }
    return out;
  };
  const prismUsers = walk(editorDir).filter((f) => /prism-code-editor/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(
    prismUsers.map((f) => f.slice(editorDir.length + 1)),
    ['svelte/CodeEditor.svelte'],
  );

  const tokens = read('src/editor/styles/_tokens.scss');
  assert.match(tokens, /--c-code-row: var\(--gray-2a\);/);
  assert.match(tokens, /--gray-2a: #2a2a2a;/);

  const conn = read('src/editor/svelte/PopupConnector.svelte');
  assert.match(conn, /data-custom-code-slot/);
  assert.match(conn, /el\?\.matches\?\.\('\.lirow'\)/);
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
