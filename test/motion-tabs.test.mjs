// The areas (no top tabs), a page's Sections | Page motion | Style | Settings, and the site's default animation timing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { checkContent } from '../src/render/validate.js';
import { DEFAULT_TIMING, defaultsProblems } from '../src/render/layout/motion.js';

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const anims = JSON.parse(
  readFileSync(new URL('../default-site/content/animations.json', import.meta.url)),
);
const esrc = (f) => readFileSync(new URL(`../src/editor/${f}`, import.meta.url), 'utf8');

test('defaults: duration, delay, ease, all optional', () => {
  assert.deepEqual(Object.keys(DEFAULT_TIMING), ['duration', 'delay', 'ease']);
  assert.deepEqual(defaultsProblems(undefined), []);
  assert.deepEqual(defaultsProblems({}), []);
  assert.deepEqual(defaultsProblems({ duration: 0.6, delay: 0, ease: 'power2.out' }), []);
  assert.equal(defaultsProblems({ duration: -1 }).length, 1);
  assert.equal(defaultsProblems({ duration: '0.6' }).length, 1);
  assert.equal(defaultsProblems({ ease: '' }).length, 1);
  assert.equal(defaultsProblems({ stagger: 0.1 }).length, 1);
  assert.equal(defaultsProblems([]).length, 1);
});

test('animations.json: with or without defaults it is valid', () => {
  assert.deepEqual(checkContent('animations.json', anims), []);
  const withDefaults = { ...anims, defaults: { duration: 0.6, delay: 0, ease: 'power2.out' } };
  assert.deepEqual(checkContent('animations.json', withDefaults), []);
  const bad = { ...anims, defaults: { duration: 'slow' } };
  assert.match(checkContent('animations.json', bad).join('\n'), /defaults\.duration/);
});

test("the engine starts every spec from the defaults (not the scroll types' ease)", () => {
  const e = read('client/anim/engine.js');
  assert.match(e, /merge\(defaultsFor\(animation\), animation, target, own, inline,/);
  assert.match(
    e,
    /merge\(defaultsFor\(animation\), animation, parse\(el\.dataset\.motionOptions\),/,
  );
  assert.match(e, /SCROLLED = new Set\(\['scroll', 'scrub-words', 'parallax'\]\)/);
});

test('no top tabs (the areas instead); page tabs Sections | Page motion | Style', () => {
  const app = read('editor/svelte/shell/App.svelte');
  assert.doesNotMatch(app, /<Tabs|TABS/);
  assert.doesNotMatch(app, /MotionPanel/);
  const c = read('editor/svelte/content/ContentPanel.svelte');
  // Element motion is in Sections now: no tab, no panel, no Colors tab
  assert.doesNotMatch(c, /element-motion|\bMotionPanel|'colors'/);
  assert.match(c, /<SectionsList[^>]*motion=\{isPage\}\s*onlibrary=\{openLibrary\}/);
  assert.match(c, /<PageMotionPanel /);
  assert.match(read('editor/svelte/content/PageHead.svelte'), /: 'Back to pages',?\s*\)?;/);
  // the Animations library: in Animations (its own area), not Site settings
  assert.match(
    c,
    /function openLibrary\(name = ''\) \{\s*ui\.library = \{ name \};\s*actions\.setPanel\('animations'\);/,
  );
  assert.doesNotMatch(c, /transitions/);
  const sl = read('editor/svelte/sections/SectionsList.svelte');
  assert.doesNotMatch(sl, /AnimLibrary|Tabs/);
  assert.doesNotMatch(sl, /<EntranceCard |<ScrollBackdropCard /);
  const pm = read('editor/svelte/content/PageMotionPanel.svelte');
  assert.match(pm, /<ScrollBackdropCard \{live\} \{file\} \/>\s*<EntranceCard /);
  assert.match(read('editor/svelte/animations/AnimationsPanel.svelte'), /<MotionSettings /);
  assert.doesNotMatch(read('editor/svelte/site-settings/SiteSettingsPanel.svelte'), /MotionSettings/);
  assert.match(read('editor/svelte/animations/MotionSettings.svelte'), /<AnimLibrary /);
});

test('browse is visitor clicks, edit arranges, and ui.mode has one writer', async () => {
  const { ui, previewClicks, setMode } = await import('../src/editor/svelte/state/ui.svelte.js');
  setMode('browse');
  assert.equal(previewClicks(), 'visitor');
  // edit always arranges (an element's motion opens from the Sections tree, not a click)
  setMode('edit');
  assert.equal(previewClicks(), 'arrange');
  setMode('browse');
  assert.equal(ui.mode, 'browse');
  // ui.mode is written only through setMode (ui.svelte.js); setPanel routes another
  // panel than Pages through setMode('browse'); never a second flag beside it
  // (the overlay and its parts: overlay-*.js)
  const overlays = readdirSync(new URL('../src/editor/', import.meta.url))
    .filter((n) => /^overlay(-[\w-]+)?\.js$/.test(n))
    .map((n) => `editor/${n}`);
  assert.ok(overlays.length > 1, 'the overlay and its parts');
  for (const f of [
    'editor/preview-runtime.js',
    ...overlays,
    'editor/svelte/shell/App.svelte',
  ])
    assert.doesNotMatch(read(f), /lastEdit|previewMode|pagesWin\.open/, f);
});

test("a widget's motion is in its card in Sections; the widget pop-up has no Motion tab", () => {
  const sc = esrc('svelte/sections/SectionCard.svelte');
  assert.match(
    sc,
    /body=\{mo && ui\.widget === widget\.id && !ui\.multi\.length \? motionBody : undefined\}/,
  );
  assert.match(sc, /<WidgetMotion/);
  const wi = esrc('svelte/widgets/WidgetInspector.svelte');
  assert.match(wi, /tabs=\{WIDGET_TABS\}/);
  assert.doesNotMatch(wi, /WidgetMotion/);
  assert.doesNotMatch(esrc('svelte/state/ui.svelte.js'), /widgetTab/);
  const cp = esrc('svelte/content/ContentPanel.svelte');
  assert.doesNotMatch(cp, /widgetTab/);
  assert.match(
    cp,
    /if \(!\(ui\.popup && ui\.widget === group\.id\)\) \{\s*selectWidgets\(\[group\.id\]\);\s*autoPopup\(\);/,
  );
  assert.doesNotMatch(esrc('svelte/widgets/WidgetMotion.svelte'), /inspector's Motion tab/);
  assert.match(esrc('svelte/content/ContentPanel.svelte'), /\{#if popG && !browsing\}/);
});

test('+ Property: source counts are "Count of a source", not properties; Sources highlights a property', () => {
  const bar = read('editor/svelte/widgets/WidgetToolbar.svelte');
  assert.match(bar, /'No source, so no properties'/);
  // both menus take their count groups from one place (../src/editor/property-groups.js)
  assert.match(bar, /countGroups\(/);
  assert.doesNotMatch(bar, /How many/);
  const field = read('editor/svelte/fields/Field.svelte');
  assert.equal(field.match(/countGroups\(/g).length, 2);
  assert.doesNotMatch(field, /How many/);
  assert.match(read('editor/property-groups.js'), /SOURCE_COUNTS = 'Count of a source'/);
  // Sources: ui.sources.property (in the URL: persist-url.test.mjs)
  assert.match(
    read('editor/svelte/state/ui.svelte.js'),
    /sources: \{ file: '', index: 0, property: '', edit: null \}/,
  );
  assert.doesNotMatch(read('editor/svelte/dialogs/SourcesDialog.svelte'), /explorer\.field/);
});

test('PageHead: Templates and site-part lines come from the areas', () => {
  const head = read('editor/svelte/content/PageHead.svelte');
  assert.match(head, /kind === 'item-template'\s*\? 'Templates'/);
  assert.match(head, /areaOf\(t\?\.id\)\?\.subtitle\(\)/);
  assert.match(head, /padding: var\(--space-3\) var\(--space-3\) var\(--space-2\)/);
});
