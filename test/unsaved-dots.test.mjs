// The editor's markers: the yellow dot means unsaved (every field, after its label); a value of
// its own (not the default) is the reset arrow, never a dot; neither moves anything.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { svelteNames, sveltePath } from './helpers/svelte-files.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const svelte = (n) => read(sveltePath(`${n}.svelte`));
const scss = read('src/editor/styles/editor.scss');

test('the dot is unsaved: yellow (the top bar\'s), the prop and class named unsaved', () => {
  assert.match(read('src/editor/styles/_mixins.scss'), /@mixin unsaved-dot \{[^}]*background: var\(--c-warning\);/);
  assert.match(svelte('App'), /\.app__pending-dot \{\s*background: var\(--c-warning\)/);
  for (const n of ['Field', 'Collapsible', 'LinkField', 'SourceField', 'ListItemRow', 'SectionCard'])
    assert.match(svelte(n), /^\s+unsaved = (false|undefined),$/m, n);
  const dir = new URL('../src/editor/svelte/', import.meta.url);
  for (const f of svelteNames().filter((f) => f.endsWith('.svelte'))) {
    const src = fs.readFileSync(new URL(f, dir), 'utf8');
    assert.doesNotMatch(src, /\bchanged=\{|is-changed|changed-dot/, f);
  }
  assert.doesNotMatch(scss, /is-changed|--size-changed/);
});

test('a field\'s dot: after its label and (i), its room always kept, the row\'s end items after it', () => {
  assert.match(scss, /\.field__label::after,[^{]*\{\s*@include unsaved-dot;\s*content: '';\s*order: 1;\s*visibility: hidden;/);
  assert.match(scss, /\.field__label > \*,\s*\.pane__head > \* \{\s*order: 2;/);
  assert.match(scss, /\.field__label > :is\(\.info-help, \.field__name, [^)]*\)[^{]*\{\s*order: 0;/);
  assert.match(scss, /\.field\.is-unsaved \.field__label::after,[^{]*\{\s*visibility: visible;/);
  // a card's: after its title, kept too
  const card = svelte('Card');
  assert.match(card, /<span class="card__title">\{title\}<\/span>/);
  assert.match(card, /\.card__title::after \{[^}]*visibility: hidden;/);
  assert.match(card, /\.card\.is-unsaved > \.card__bar \.card__title::after \{\s*visibility: visible;/);
});


test('a ListItemRow without a grip: the same reserved ::after after the name, not a far-right copy', () => {
  // share Field / pane's ::after in editor.scss; the name is only as wide as the title
  assert.match(scss, /\.field__label::after,[^{]*\.list-item-row:not\(:has\(\.list-item-row__grip\)\) \.list-item-row__name::after [^{]*\{\s*@include unsaved-dot;/);
  assert.match(
    scss,
    /\.pane__head\.is-unsaved::after,\s*\.list-item-row\.is-unsaved:not\(:has\(\.list-item-row__grip\)\) \.list-item-row__name::after \{\s*visibility: visible;/,
  );
  const row = svelte('ListItemRow');
  assert.doesNotMatch(row, /list-item-row__mark/);
  assert.match(
    row,
    /\.list-item-row:not\(:has\(\.list-item-row__grip\)\) \.list-item-row__name \{\s*@include row\(var\(--space-2\)\);\s*width: fit-content;\s*max-width: 100%;/,
  );
  assert.doesNotMatch(row, /grid-template-columns:[^;]*1fr\) var\(--size-unsaved\)/);
  assert.match(row, /\.list-item-row:not\(:has\(\.list-item-row__grip\)\) > \.list-item-row__dot \{\s*display: none;/);
  assert.match(row, /class="list-item-row__dot"/);
  assert.match(row, /<span class="list-item-row__label">\{name\}<\/span>/);
});

test('a value of its own is the reset arrow: Motion\'s elements and Theme › Color\'s cards get one, no dot', () => {
  const motion = svelte('MotionElements');
  // an unsaved change to an element's own values: the yellow dot after its id, its room kept
  assert.match(motion, /base && live\.changed\(file, layerPtr\(null, \{ id \}, 'element', base\)\) && 'is-unsaved'/);
  assert.match(motion, /\.motion-elements__id::after \{\s*@include unsaved-dot;[^}]*visibility: hidden;/);
  assert.match(motion, /&\.is-unsaved \.motion-elements__id::after \{\s*visibility: visible;/);
  assert.match(motion, /\{#if base && elementOf\(el, id\)\}\s*<ResetArrow/);
  assert.match(motion, /live\.store\.remove\(file, layerPtr\(null, \{ id \}, 'element', base\)/);
  // its slot at the row's end is always kept
  assert.match(motion, /&\.has-reset \{\s*padding-right: calc\(var\(--space-3\) \+ 16px \+ var\(--space-2\)\);/);
  const color = svelte('ColorElement');
  assert.match(color, /\.color-element__colors-reset \{[^}]*width: 16px;/);
  assert.match(color, /live\.store\.set\(THEME, `\/roleColors\/\$\{name\}`, undefined/);
});

test('small fixes: palette slots are full rows, section cards have no second line, the backdrop card says On/Off', () => {
  const color = svelte('ColorElement');
  const palette = color.slice(color.indexOf('key="theme-color:palette"'), color.indexOf('</Collapsible>', color.indexOf('key="theme-color:palette"')));
  assert.doesNotMatch(palette, /\bhalf\b/);
  assert.doesNotMatch(color, /\.fields > \.hexf/);
  // the widgets' motion is in the section cards (no second card per section)
  assert.doesNotMatch(svelte('SectionsList'), /title="Section \{s\.at \+ 1\}"/);
  const backdrop = svelte('ScrollBackdropCard');
  assert.match(backdrop, /name=\{backdrop\}/);
  assert.match(backdrop, /'On' : 'Off'/);
});

test('one unsaved dot: every dot rule in the editor takes its size from unsaved-dot (--size-unsaved, 6px)', () => {
  assert.match(read('src/editor/styles/_tokens.scss'), /--size-unsaved:\s*6px;/);
  // dots that are not the unsaved dot: the Position grid's cell dots, a Role colors preview's
  // accent dot, a smart color's swatch
  const NOT_UNSAVED = ['.position__dot', '.color-element__chip-dot', '.color-element__smart-dot'];
  const files = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(p);
      else if (/\.(svelte|scss)$/.test(e.name)) files.push(p);
    }
  };
  walk('src/editor');
  const hits = [];
  for (const f of files) {
    let src = fs.readFileSync(f, 'utf8');
    if (f.endsWith('.svelte')) src = [...src.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
    src = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const m of src.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const sel = m[1].trim().replace(/\s+/g, ' ');
      if (!/dot/i.test(sel) || NOT_UNSAVED.includes(sel)) continue;
      if (/(?:^|[\s;])(?:width|height|inline-size|block-size)\s*:\s*\d/.test(m[2])) hits.push(`${f}: ${sel}`);
    }
  }
  assert.deepEqual(hits, [], 'a dot sized by hand: use @include unsaved-dot');
});

test("the header's status dot is the shared 6px dot, its slot always kept", () => {
  const app = svelte('App');
  assert.match(app, /<i class=\{\['app__pending-dot', pending\.kind === 'none' && 'is-off'\]\} aria-hidden="true"><\/i>/);
  assert.doesNotMatch(app, /\{#if pending\.kind !== 'none'\}<i class="app__pending-dot"/);
  assert.match(app, /&-dot \{\s*@include unsaved-dot;\s*background: var\(--c-success\);\s*&\.is-off \{\s*visibility: hidden;/);
});
