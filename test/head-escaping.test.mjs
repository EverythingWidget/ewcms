// Page head escaping (#138): theme fonts keep their quotes in <style>, JSON inside a <script>
// (JSON-LD, page curtains, consent code) can't close the script, and an album's accent is only
// used when it is a color. Reads the rendered head and body of the site-a fixture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadContent } from '../src/cli/content.mjs';
import * as render from '../src/render/render.js';
import { buildRoutes } from '../src/render/routes.js';
import { checkItems } from '../src/render/schemas.js';
import { slotStored } from '../src/render/custom-code.js';
import { CONSENT_CODE_ID } from '../src/render/consent.js';
import { SITE_A } from './fixtures/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { themeWarning } from '../src/cli/cli.mjs';
import { loadSiteConfig } from '../src/cli/site-config.mjs';
import { tempDir } from './helpers/temp-dir.mjs';

const content = loadContent(SITE_A);
const { routes } = buildRoutes(content);
const home = routes.find((r) => r.path === '/');

/** The text inside the first <script ...> whose opening tag matches `open`. */
const scriptText = (markup, open) => {
  const at = markup.indexOf(open);
  assert.notEqual(at, -1, `${open} is in the markup`);
  const start = markup.indexOf('>', at) + 1;
  return markup.slice(start, markup.indexOf('</script>', start));
};

test('JSON-LD: a site name with </script> stays inside the block and parses back to the same name', () => {
  const name = 'Studio </script><script>alert(1)</script>';
  const c = {
    ...content,
    site: { ...content.site, name, social: [{ url: 'https://x.test/</script>' }] },
  };
  const { head } = render.renderRoute(home, c);
  const ld = scriptText(head, '<script type="application/ld+json"');
  assert.ok(!ld.includes('<'), `no < inside the JSON-LD block: ${ld}`);
  const data = JSON.parse(ld);
  assert.equal(data.name, name);
  assert.deepEqual(data.sameAs, ['https://x.test/</script>']);
});

test('page curtains: no < inside the script block, and it parses back', () => {
  const pages = structuredClone(content.pages);
  pages.about = { ...pages.about, transition: { curtain: 'off', note: '</script><b>' } };
  const c = { ...content, pages };
  const { body } = render.renderRoute(home, c);
  const json = scriptText(body, '<script type="application/json" id="page-curtains"');
  assert.ok(!json.includes('<'));
  assert.equal(JSON.parse(json)['/about/'].note, '</script><b>');
});

test('consent code: no < inside the script block, and it parses back', () => {
  const code = '<div id="gated"></div></script><script>alert(1)</script>';
  const c = {
    ...content,
    site: { ...content.site, cookieBanner: true, customCode: { bodyEnd: slotStored(code, true) } },
  };
  const { body } = render.renderRoute(home, c);
  const json = scriptText(body, `<script type="application/json" id="${CONSENT_CODE_ID}"`);
  assert.ok(!json.includes('<'));
  assert.equal(JSON.parse(json).bodyEnd, code);
});

const accentIn = (head) => head.match(/<style id="theme-vars">[\s\S]*?--accent: ([^;]*);/)?.[1];
const withAccent = (id, accent) => ({
  ...content,
  sources: {
    ...content.sources,
    people: content.sources.people.map((p) => (p.id === id ? { ...p, accent } : p)),
  },
});
const personRoute = (c, id) => buildRoutes(c).routes.find((r) => r.album?.id === id);

test('album accent: a #rrggbb accent renders as is', () => {
  const route = personRoute(content, 'noor-vermeer');
  assert.equal(accentIn(render.renderRoute(route, content).head), '#c9a27a');
});

test("album accent: an accent with ; } adds no CSS rule, and the cover's color is used", () => {
  const bad = '#ff0000; } body { background: url(https://evil.test/x) }';
  const c = withAccent('noor-vermeer', bad);
  const { head } = render.renderRoute(personRoute(c, 'noor-vermeer'), c);
  assert.ok(!head.includes('evil.test'), 'no injected rule');
  // same as no accent at all: the cover's color
  const none = withAccent('noor-vermeer', '');
  assert.equal(
    accentIn(head),
    accentIn(render.renderRoute(personRoute(none, 'noor-vermeer'), none).head),
  );
  const colorName = withAccent('noor-vermeer', 'red');
  assert.notEqual(
    accentIn(render.renderRoute(personRoute(colorName, 'noor-vermeer'), colorName).head),
    'red',
  );
});

test('content check: an album accent that is not #rrggbb is refused', () => {
  const schema = content.schemas.people;
  const items = (accent) => [{ ...content.sources.people[0], accent }];
  assert.deepEqual(checkItems(items('#c9a27a'), schema), []);
  assert.deepEqual(checkItems(items(''), schema), []);
  const bad = checkItems(items('#ff0000; } body { background: red }'), schema);
  assert.equal(bad.length, 1);
  assert.match(bad[0], /"Accent color" must be a color "#rrggbb"/);
});

// theme/meta.json fonts: family and fallback are free strings written into <style id="theme-vars">

const styleCloses = (markup) => markup.split('</style>').length - 1;

test('theme font: a fallback with </style> does not close the style block in the head', () => {
  const plain = {
    ...content,
    theme: { ...content.theme, typography: { fonts: { display: 'Evil' } } },
    fonts: [{ family: 'Evil', fallback: 'serif' }],
  };
  const hostile = {
    ...plain,
    fonts: [{ family: 'Evil', fallback: 'serif; } </style><script>alert(1)</script><style>' }],
  };
  const a = render.renderRoute(home, plain).head;
  const b = render.renderRoute(home, hostile).head;
  assert.match(a, /--f-display: 'Evil', serif/, 'the font stack is in the head');
  assert.equal(styleCloses(b), styleCloses(a), 'no extra </style>');
  assert.ok(!b.includes('<script>alert(1)'), 'no injected script');
});

test('check: a theme font family or fallback with <, {, } or ; is reported', () => {
  const root = tempDir('head-fonts-');
  fs.mkdirSync(path.join(root, 'theme'));
  fs.mkdirSync(path.join(root, 'content'));
  const write = (fonts) =>
    fs.writeFileSync(path.join(root, 'theme/meta.json'), JSON.stringify({ name: 'X', fonts }));
  write([
    { family: 'DM Mono', fallback: "ui-monospace, 'SFMono-Regular', Menlo, monospace" },
    { family: 'Momo Trust Display', fallback: "'Didot', 'Times New Roman', serif" },
  ]);
  assert.doesNotMatch(themeWarning(loadSiteConfig(root)), /must not contain/);
  const bad = tempDir('head-fonts-');
  fs.mkdirSync(path.join(bad, 'theme'));
  fs.mkdirSync(path.join(bad, 'content'));
  fs.writeFileSync(
    path.join(bad, 'theme/meta.json'),
    JSON.stringify({
      name: 'X',
      fonts: [
        { family: 'Evil', fallback: 'serif; } </style><script>alert(1)</script>' },
        { family: 'Bad{', fallback: 'serif' },
      ],
    }),
  );
  const w = themeWarning(loadSiteConfig(bad));
  assert.match(w, /meta\.json fonts\[0\] "fallback" must not contain <, \{, \} or ;/);
  assert.match(w, /meta\.json fonts\[1\] "family" must not contain <, \{, \} or ;/);
});
