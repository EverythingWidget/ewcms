// One click-to-open row. ExplorerRow, AreaCard and the Sources items' .srow are ListItemRow:
// its box, sibling buttons, › last, whole-box focus and grip Alt+↑/↓ exist there and nowhere
// else. WidgetRow, SectionCard's .widget-row__card and PagesList's .page-row stay as they are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { svelteNames } from './helpers/svelte-files.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const svelteDir = new URL('../src/editor/svelte/', import.meta.url);
const read = (f) => readFileSync(new URL(f, svelteDir), 'utf8');
const files = svelteNames().filter((f) => f.endsWith('.svelte'));
const code = (s) => s.replace(/<!--[\s\S]*?-->/g, '');
const row = read('controls/ListItemRow.svelte');

const CALLERS = [
  'shell/AreaList.svelte',
  'theme/ThemePanel.svelte',
  'dialogs/SourcesDialog.svelte',
  'dialogs/MediaDialog.svelte',
  'dialogs/ItemDialog.svelte',
  'dialogs/PreviewDialog.svelte',
  'site-settings/CustomCodeSlots.svelte',
];

test('ExplorerRow and AreaCard are gone; the one row is ListItemRow', () => {
  assert.equal(existsSync(`${root}/src/editor/svelte/ExplorerRow.svelte`), false);
  assert.equal(existsSync(`${root}/src/editor/svelte/AreaCard.svelte`), false);
  assert.ok(existsSync(`${root}/src/editor/svelte/controls/ListItemRow.svelte`));
  for (const f of files) {
    const s = code(read(f));
    assert.doesNotMatch(s, /import \w+ from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)(ExplorerRow|AreaCard)\.svelte'/, f);
    assert.doesNotMatch(s, /<(ExplorerRow|AreaCard)\b/, f);
  }
});

test('no second click-to-open row, no hand-written icon-name-chevron row', () => {
  for (const name of ['ExplorerRow.svelte', 'AreaCard.svelte', 'AreaRow.svelte', 'ListRow.svelte'])
    assert.equal(existsSync(`${root}/src/editor/svelte/${name}`), false, name);
  // leftover chrome of the three merged rows
  const editor = `${root}/src/editor`;
  const walk = (dir, out = []) => {
    for (const n of readdirSync(dir, { withFileTypes: true })) {
      const p = `${dir}/${n.name}`;
      if (n.isDirectory()) walk(p, out);
      else if (/\.(svelte|scss|js|md)$/.test(n.name)) out.push(p);
    }
    return out;
  };
  for (const p of walk(`${editor}`)) {
    const s = readFileSync(p, 'utf8');
    const rel = p.slice(editor.length + 1);
    assert.doesNotMatch(s, /\bclass=\{\['xrow'|\bclass="xrow\b|\.xrow\b/, rel);
    assert.doesNotMatch(s, /\bclass=\{\['arow'|\bclass="arow\b|\.arow\b/, rel);
    assert.doesNotMatch(s, /\bclass=\{\['srow'|\.srow\b|srow__|data-srow/, rel);
    assert.doesNotMatch(s, /(?<![-\w])item-row(?![-\w])/, rel);
  }
  // a new icon-name-chevron click row would be a new fa-chevron-right in a row besides
  // ListItemRow and the rows this change must not touch
  const allowedChevron = new Set([
    'controls/ListItemRow.svelte',
    'widgets/WidgetRow.svelte',
    'content/PagesList.svelte',
    'controls/Collapsible.svelte',
    'fields/ColorElement.svelte',
    'animations/EntranceCurtain.svelte',
  ]);
  for (const f of files) {
    if (allowedChevron.has(f)) continue;
    assert.doesNotMatch(code(read(f)), /fa-chevron-right/, f);
  }
  // the rows this change must not touch are still themselves
  assert.match(read('widgets/WidgetRow.svelte'), /widget-row__card/);
  assert.doesNotMatch(read('widgets/WidgetRow.svelte'), /ListItemRow/);
  assert.doesNotMatch(read('sections/SectionCard.svelte'), /ListItemRow/);
  assert.match(read('content/PageRow.svelte'), /'page-row',/);
  assert.match(read('content/PagesList.svelte'), /<PageRow\b/);
  assert.doesNotMatch(code(read('content/PagesList.svelte')), /<ListItemRow/);
});

test('the ListItemRow call sites use it; Sources items have its grip', () => {
  for (const f of CALLERS) assert.match(code(read(f)), /<ListItemRow\b/, f);
  const sources = read('dialogs/SourcesDialog.svelte');
  assert.match(sources, /rowsOf\(itemsEl, '\.list-item-row'\)/);
  assert.match(sources, /\bgrip[\s\S]*ongrab=\{\(e\) => ld\.grab\(e, \{ j: i \}\)\}/);
  assert.match(sources, /onmove=\{move\}/);
  assert.doesNotMatch(sources, /async function nudge/);
  assert.match(code(read('shell/AreaList.svelte')), /go=\{!win\}/);
  assert.match(code(read('dialogs/MediaDialog.svelte')), /\bgo\b/);
  assert.match(code(read('dialogs/PreviewDialog.svelte')), /go=\{!last\}/);
});

test('buttons sit in the box, the › is last, focus rings the whole box', () => {
  // sibling buttons, never a button inside a button: grip and main are siblings; edit/remove in a non-button actions wrap
  assert.match(row, /class="list-item-row__grip"/);
  assert.match(row, /class="list-item-row__main"/);
  assert.match(row, /class="list-item-row__actions"/);
  const actions = row.slice(row.indexOf('class="list-item-row__actions"'), row.indexOf('</div>', row.indexOf('class="list-item-row__actions"')));
  assert.match(actions, /\{#if onedit\}/);
  assert.match(actions, /\{#if onremove\}/);
  assert.ok(actions.indexOf('{#if onedit}') < actions.indexOf('{#if onremove}'));
  assert.ok(actions.indexOf('{#if onremove}') < actions.indexOf('{:else if go}'));
  assert.match(actions, /\{:else if go\}\s*<span class="list-item-row__go"/);
  assert.match(row, /&:focus-within:has\(:focus-visible\) \{\s*@include focus-ring;/);
  // no hex, no real opacity in the component (solid tokens for dialog hover / selected)
  assert.doesNotMatch(row, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(row.slice(row.indexOf('<style')), /\bopacity\s*:/);
  const tokens = readFileSync(new URL('../src/editor/styles/_tokens.scss', import.meta.url), 'utf8');
  assert.match(tokens, /--c-lirow-sel: #24434d;/);
  assert.match(row, /background: var\(--c-lirow-hover\)/);
  assert.match(row, /background: var\(--c-lirow-sel\)/);
});

test('Alt+↑/↓ nudges only when the grip has focus, then keeps focus on the moved grip', () => {
  // the ListField / ImageList shape: preventDefault, stopPropagation, onmove, tick, focus the grip
  assert.match(row, /e\.preventDefault\(\);/);
  assert.match(row, /e\.stopPropagation\(\);/);
  assert.match(row, /onmove\(index, to\)/);
  assert.match(row, /await tick\(\)/);
  assert.match(row, /\[data-lirow="\$\{to\}"\] \.list-item-row__grip`\)\?\.focus\(\)/);
  // only when the grip has focus (rows without a grip are not reorderable)
  assert.match(row, /if \(!grip \|\| !onmove\) return;/);
  assert.match(row, /if \(!e\.target\.closest\?\.\('\.list-item-row__grip'\)\) return;/);
  assert.match(row, /data-lirow=\{grip \? index : undefined\}/);
  // Sources defers to it (no local nudge)
  assert.doesNotMatch(read('dialogs/SourcesDialog.svelte'), /function nudge/);
  assert.match(read('dialogs/SourcesDialog.svelte'), /onmove=\{move\}/);
});
