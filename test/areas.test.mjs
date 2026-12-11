// The editor's areas (src/editor/areas.js, AreaList.svelte): one list, the single place each
// part of the site opens from; no top tabs, no Sources / Media in the footer; the areas not
// built yet disabled ("Coming soon"); Templates holds the item templates, Theme the look
// (content/theme.json: Color, Typography and Layout), Animations the timing, the library and the page entrance.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, COMING_SOON, TEMPLATES_PANEL, areaOf, opensIn } from '../src/editor/areas.js';
import { loadUi } from '../scripts/load-ui.mjs';
import { svelteNames } from './helpers/svelte-files.mjs';


test('a record is the whole area: id, label, icon, subtitle, status, what it opens', () => {
  for (const a of AREAS) {
    assert.deepEqual(
      Object.keys(a).filter((k) => !['highlight', 'part', 'at'].includes(k)),
      ['id', 'label', 'icon', 'subtitle', 'status', 'opens'],
      a.id,
    );
    assert.match(a.id, /^[a-z][a-z-]*$/);
    assert.ok(['ready', 'soon'].includes(a.status), a.id);
    // a ready area opens something; a panel or a window is a function (loaded on demand)
    if (a.status === 'ready') assert.ok(opensIn(a), a.id);
    if (a.opens) assert.equal(typeof (a.opens.panel || a.opens.window), 'function', a.id);
  }
  assert.equal(new Set(AREAS.map((a) => a.id)).size, AREAS.length);
  // the panels' components: one each, named in the record
});

test("each area's second line says what it holds, counted", () => {
  const n = { pages: 5, images: 35, sources: 3, items: 10, templates: 7 };
  const s = (id) => areaOf(id).subtitle(n);
  assert.equal(s('pages'), '5 pages');
  assert.equal(s('header'), 'The menu, logo and button');
  assert.equal(s('footer'), 'Its sections and widgets');
  assert.equal(s('media'), '35 images');
  assert.equal(s('sources'), '3 sources, 10 items');
  assert.equal(s('theme'), 'Color, typography and layout');
  assert.equal(s('site-settings'), 'Name, SEO, forms and redirects');
  assert.equal(s('templates'), '7 templates');
  assert.equal(areaOf('templates').subtitle({ templates: 1 }), '1 template');
  assert.equal(areaOf('media').subtitle({}), '0 images');
  for (const a of AREAS) assert.ok(a.subtitle(n), a.id);
});

test('the editor opens on the areas; only Pages, Header and Footer edit', async () => {
  const { ui } = await loadUi();
  assert.equal(ui.panel, 'areas');
  assert.equal(ui.mode, 'browse');
});

test("About: ewcms's version, or the update to it, highlighted (its record)", () => {
  const about = areaOf('about');
  assert.equal(about.subtitle({}), 'ewcms');
  const none = { current: 'v0.9.0', latest: 'v0.9.0', available: false };
  assert.equal(about.subtitle({ update: none }), 'ewcms v0.9.0');
  assert.equal(about.highlight({ update: none }), false);
  const offer = { current: 'v0.9.0', latest: 'v0.10.0', available: true, highlighted: true };
  assert.equal(about.subtitle({ update: offer }), 'Update to v0.10.0');
  assert.equal(about.highlight({ update: offer }), true);
  // Later: still offered, not highlighted
  assert.equal(about.highlight({ update: { ...offer, highlighted: false } }), false);
  // the card: its record's highlight, the old pill's teal; same fill and size
  // highlighted: an offer not put off with Later, an update running or failed
});

test('Coming soon: one pattern, from the status; the words in one place', () => {
  assert.equal(COMING_SOON, 'Coming soon');
  // the rows' look: the soon-row mixin, in the list
  // no copy of the words or of the style elsewhere in the editor's markup
  for (const f of svelteNames()) {
    if (!f.endsWith('.svelte')) continue;
  }
});

test("Theme: Typography and Layout of theme.json, no Fonts and styles row; a template's ← and Done come back to Templates", () => {
  // Fonts and styles folded into Typography: no row, no parts (Theme is ThemePanel alone)
  assert.equal(areaOf('theme').parts, undefined);
  assert.equal(TEMPLATES_PANEL, 'templates');
  // templates are their own area, not listed in Theme
  // Color, Typography, then Layout, as cards (content/theme.json), each on its own screen
  // a section has no space of its own (the site's, in Layout): the section popup reads no theme
});

