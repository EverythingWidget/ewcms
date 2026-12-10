// The widget toolbar: its buttons and order, collapsing by the preview width, its menus, drags.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { widgetBox } from '../src/editor/toolbar-place.svelte.js';
import { previewDoc } from './helpers/toolbar-preview.mjs';

const src = (f) => readFileSync(new URL(`../src/editor/${f}`, import.meta.url), 'utf8');
const bar = readFileSync(
  new URL('../src/editor/svelte/WidgetToolbar.svelte', import.meta.url),
  'utf8',
);
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('one widget selected: the section toolbar has its actions and a gear; rows have none', () => {
  const st = src('svelte/SectionToolbar.svelte');
  for (const s of [
    'location-crosshairs',
    'copy',
    'angles-down',
    'angles-up',
    'trash',
    'onclick={openPopup}',
  ])
    assert.ok(st.includes(s), s);
  const row = src('svelte/WidgetRow.svelte');
  // the row's one button is Replay (its motion, a page's Sections tab): no row actions
  assert.doesNotMatch(row, /onduplicate|ondelete|onshow/);
  assert.equal((row.match(/<Button/g) || []).length, 1);
  assert.match(row, /<Button\s+variant="ghost"\s+icon="play"\s+aria-label="Replay"/);
});

test('one widget: toolbar order add, gear, locate, eye, copy, trash; layers only for several', () => {
  const st = src('svelte/SectionToolbar.svelte');
  const body = st.slice(st.indexOf('{#if group}'), st.indexOf('{:else if addOnly}'));
  const icons = [...body.matchAll(/icon=(?:"([a-z-]+)"|\{allOff \? 'eye-slash' : '(eye)'\})/g)].map(
    (m) => m[2] || m[1],
  );
  assert.deepEqual(icons, [
    'plus',
    'gear',
    'location-crosshairs',
    'eye',
    'copy',
    'angles-down',
    'angles-up',
    'trash',
  ]);
  assert.match(body, /\{#if !one\}\s*<Button\s+variant="ghost"\s+icon="angles-down"/);
});

test('one section: its name in its own casing, then + gear ↑ ↓ trash ⋯ (the + where a widget has it)', () => {
  const st = src('svelte/SectionToolbar.svelte');
  const body = st.slice(
    st.indexOf('{:else if s}'),
    st.indexOf('{:else}', st.indexOf('{:else if s}')),
  );
  const icons = [...body.matchAll(/icon="([a-z-]+)"/g)].map((m) => m[1]);
  // six buttons, + first: as one widget's six (plus, gear, locate, eye, copy, trash), so the +
  // sits in the same place when the selection switches
  assert.deepEqual(icons, ['plus', 'gear', 'arrow-up', 'arrow-down', 'trash', 'ellipsis']);
  assert.match(
    body,
    /^\{:else if s\}\s*<p class="section-toolbar__name" \{title\}>\{title\}<\/p>\s*<span class="section-toolbar__gap"><\/span>/,
  );
  assert.match(
    body,
    /<Button\s+variant="ghost"\s+icon="plus"\s+aria-label="Add widget to \{title\}"\s+title="Add widget to this section"\s+aria-haspopup="dialog"\s+disabled=\{!on \|\| locked\}\s+onclick=\{\(\) => onadd\(at\)\}/,
  );
  // no + Add widget text button there (a template's addOnly keeps its own)
  assert.doesNotMatch(body, /section-toolbar__add|>Add widget/);
  // its display name: the typed name, else "Section N"
  assert.match(
    st,
    /const title = \$derived\(\s*(?:s\?\.synced\s*\?[^\n]*\n\s*:\s*)?\(s && typeof s\.name === 'string' && s\.name\.trim\(\)\)\s*\|\|\s*`Section \$\{at \+ 1\}`,\s*\);/,
  );
  // .section-toolbar__name keeps its casing; .section-toolbar__count (a widget's IMAGE) stays uppercase
  const css = (cls) => st.slice(st.indexOf(`.${cls} {`), st.indexOf('}', st.indexOf(`.${cls} {`)));
  assert.doesNotMatch(css('section-toolbar__name'), /text-transform/);
  assert.match(css('section-toolbar__name'), /color: var\(--c-widget-accent\);/);
  assert.match(css('section-toolbar__count'), /@include heading-caps;/);
});

test("a section card's title in its own casing; its bar's size, colour and tracking stay", () => {
  const card = src('svelte/SectionCard.svelte');
  assert.match(
    card,
    /:global\(\.card\[data-section\^='sec-'\] > \.card__bar\) \{\s*text-transform: none;\s*\}/,
  );
  const col = src('svelte/Card.svelte');
  const bar = col.slice(
    col.indexOf('.card__bar {'),
    col.indexOf('> :global(*)', col.indexOf('.card__bar {')),
  );
  for (const d of [
    '@include heading-caps;', // #63: fs-sm, 0.1em, 500, uppercase
    'color: var(--c-text-dim);',
  ])
    assert.ok(bar.includes(d), d); // other cards (Motion, SEO …) keep their uppercase titles
});

test('the marks go into … by the frame width only', () => {
  const s = src('svelte/WidgetToolbar.svelte');
  assert.match(s, /const room = box\.frameRight - box\.frameLeft - 16;/);
  assert.doesNotMatch(s, /Math\.max\(box\.w, 280\)/);
});

test('every widget gets the toolbar: divider (text only), Auto, its size', () => {
  const s = src('svelte/WidgetToolbar.svelte');
  assert.match(s, /const shown = \$derived\(!!\(where && widget && pos\)\)/);
  assert.match(s, /\{#if hasText\}<span class="widget-toolbar__div"/);
  assert.match(s, /icon="up-down"/);
  assert.match(s, /class="widget-toolbar__size"/);
  assert.match(s, /width: 16ch;/);
});

test('the toolbar stays mounted while a widget is dragged', () => {
  // shown hides it with a class (is-hidden), it is not removed
  assert.match(bar, /const shown = \$derived\(!!\(where && widget && pos\)\);/);
  assert.match(bar, /!shown && 'is-hidden'/);
  assert.equal(widgetBox(previewDoc({ hold: 'resize' }), 'wdg-a').dragging, true);
});

test('while resizing the bar is see-through for the pointer', () => {
  assert.match(bar, /dragging && 'is-dragging'/);
  assert.match(bar, /&\.is-dragging \{\s*pointer-events: none;\s*\}/);
});

test("a press on a widget's body hides the toolbar in place; a resize keeps it", () => {
  assert.equal(widgetBox(previewDoc({ hold: 'move' }), 'wdg-a').moving, true);
  assert.equal(widgetBox(previewDoc({ hold: 'resize' }), 'wdg-a').moving, false);
  assert.match(bar, /moving && 'is-moving'/);
  assert.match(bar, /&\.is-moving \{\s*visibility: hidden;\s*pointer-events: none;\s*\}/);
  assert.doesNotMatch(bar, /&\.is-moving \{[^}]*display:\s*none/);
});

test('a pick in the Style dropdown closes it (G4)', () => {
  const fn = bar.slice(bar.indexOf('function pickStyle'), bar.indexOf('\n  // the lines selected'));
  assert.match(fn, /open = null/);
  // same-widget edits still do not close menus: only a new widget id does
  assert.match(bar, /const whereId = \$derived\(where\?\.id\)/);
});

test('the text toolbar menu: out of the flow, over the bar when there is no room under it', () => {
  const bar = read('src/editor/svelte/WidgetToolbar.svelte');
  assert.match(bar, /popUp = need > below && above > below/);
  assert.match(bar, /Math\.min\(stage\.bottom, innerHeight\)/);
  assert.match(bar, /\.widget-toolbar__pop \{[^}]*position: absolute;/);
});

test('the widget pop-up: a 2px accent ring in front of a deep drop shadow (its own token)', () => {
  const tokens = readFileSync(
    new URL('../src/editor/styles/_tokens.scss', import.meta.url),
    'utf8',
  );
  const pop = readFileSync(
    new URL('../src/editor/svelte/SettingsPopup.svelte', import.meta.url),
    'utf8',
  );
  assert.match(
    tokens.replace(/\s+/g, ' '),
    /--shadow-pop-widget: 0 0 0 2px var\(--c-widget-accent\), 0 2px 4px var\(--black-a50\), 0 16px 40px var\(--black-a65\), 0 40px 96px var\(--black-a80\);/,
  );
  assert.match(pop, /\.settings-popup--widget \{[\s\S]*?box-shadow: var\(--shadow-pop-widget\);/);
  assert.match(pop, /\.settings-popup--section \{[\s\S]*?box-shadow: var\(--shadow-pop-section\);/);
});
