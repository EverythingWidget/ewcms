// UI text (src/render/strings.js): core English defaults under the site's strings.json, and the
// site settings the shell and head take: lang, themeColor, entityType, the editor's title.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CORE_STRINGS, stringsOf, t } from '../src/render/strings.js';
import { renderRoute, getRoutes } from '../src/render/render.js';
import { checkContent } from '../src/render/validate.js';
import { editorShell } from '../src/cli/vite-plugin-static-site.mjs';
import { loadContent } from '../src/cli/content.mjs';
import { SITE_A } from './fixtures/index.mjs';

test('t: the site string, else the core default; placeholders filled', () => {
  const ctx = { strings: { header: { menu: 'Menú' }, carousel: { prev: 'Vorige' } } };
  assert.equal(t(ctx, 'header.menu'), 'Menú');
  assert.equal(t(ctx, 'header.close'), 'Close');
  assert.equal(t(ctx, 'carousel.prev'), 'Vorige');
  assert.equal(t(ctx, 'carousel.show', { n: 3 }), 'Show slide 3');
  assert.equal(t({}, 'carousel.of', { n: 1, total: 9 }), '1 of 9');
  assert.equal(t({}, 'nope.key'), 'nope.key');
  assert.deepEqual(stringsOf({ header: { clock: 'NL' } }).header, {
    ...CORE_STRINGS.header,
    clock: 'NL',
  });
});

test('a site with its own strings renders them; without, the English defaults', () => {
  const base = loadContent(SITE_A);
  const route = getRoutes(base).find((r) => r.page === 'home');
  const en = renderRoute(route, base).body;
  assert.match(en, />Skip to content</);
  assert.match(en, />Scroll</);
  assert.match(en, />Menu</);
  assert.match(en, /data-open-label="Close"/);
  assert.match(en, />NL</);
  const nl = {
    ...base,
    strings: { ...base.strings, page: { skip: 'Naar de inhoud' }, hero: { scroll: 'Scrol' } },
  };
  const out = renderRoute(route, nl).body;
  assert.match(out, />Naar de inhoud</);
  assert.match(out, /<i><\/i>Scrol</);
  assert.doesNotMatch(out, /Skip to content/);
});

test('strings.json: groups are objects', () => {
  assert.deepEqual(checkContent('strings.json', { version: 1, carousel: { prev: 'x' } }), []);
  assert.equal(checkContent('strings.json', { version: 1, carousel: 'x' }).length, 1);
});

test('site.json lang and theme.json themeColor and scheme reach the shell, entityType the JSON-LD', () => {
  const base = loadContent(SITE_A);
  const route = getRoutes(base).find((r) => r.page === 'home');
  const site = { ...base.site, lang: 'nl', themeColor: '#654321', entityType: 'Organization' };
  const theme = { color: { themeColor: '#123456', scheme: 'light' } };
  const r = renderRoute(route, { ...base, site, theme });
  assert.equal(r.lang, 'nl');
  assert.equal(r.themeColor, '#123456'); // theme.json's; site.json's is a leftover, ignored
  assert.equal(r.scheme, 'light');
  assert.equal(renderRoute(route, { ...base, site }).themeColor, ''); // none: the shell's own
  assert.equal(renderRoute(route, { ...base, site }).scheme, '');
  assert.match(r.head, /"@type":"Organization"/);
  assert.match(renderRoute(route, base).head, /"@type":"Person"/, 'the default');
});

test("the editor's page: its title names the site, its lang the site's", () => {
  const shell = '<html lang="en" class="editor-html"><head><title>Editor</title></head></html>';
  assert.equal(
    editorShell(shell, { name: 'A & B', lang: 'nl' }),
    '<html lang="nl" class="editor-html"><head><title>Editor · A &#38; B</title></head></html>',
  );
  assert.match(editorShell(shell, {}), /<title>Editor<\/title>/);
  assert.ok(
    editorShell(shell, { name: "US$$ $' $&" }).includes("Editor · US$$ $' $&"),
    "a $ in the site name is left as written",
  );
});

test('t uses the built-in Dutch pack when the site lang is nl, and a site string still wins', () => {
  assert.equal(t({ site: { lang: 'nl' } }, 'consent.accept'), 'Accepteren');
  assert.equal(t({ site: { lang: 'nl-BE' } }, 'consent.settings'), 'Cookie-instellingen');
  assert.equal(t({ site: { lang: 'nl' } }, 'embed.map'), 'Kaart');
  assert.equal(t({ site: { lang: 'en' } }, 'consent.accept'), 'Accept');
  assert.equal(
    t({ site: { lang: 'nl' }, strings: { consent: { accept: 'OK' } } }, 'consent.accept'),
    'OK',
  );
});
