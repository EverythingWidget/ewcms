// Dropdown: one option list on the Popover shell (no tip, 4px gap, width="fit").
// Behaviour that fails on the old Select / Style shells: arrow / Home / End movement,
// a reserved tick on the right edge, the selected tint token, and width="fit"
// (at least the trigger, as wide as the content, at most the pane minus 16px).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { firstOption, lastOption, nextOption } from '../src/editor/svelte/controls/dropdown-nav.js';
import { popoverLeft, popoverMaxWidth, popoverWidth } from '../src/editor/svelte/controls/popover-side.js';
import { svelteNames } from './helpers/svelte-files.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const dd = read('src/editor/svelte/controls/Dropdown.svelte');
const rowSrc = read('src/editor/svelte/controls/OptionRow.svelte');
const markup = dd.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
const styles = (rowSrc.match(/<style[\s\S]*?<\/style>/) || [''])[0];
const rowMarkup = rowSrc.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
const tokens = read('src/editor/styles/_tokens.scss');

const OPTS = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B', disabled: true },
  { value: 'c', label: 'C' },
  { value: 'd', label: 'D' },
];

test('nextOption wraps and skips disabled rows', () => {
  assert.equal(nextOption(OPTS, 0, 1), 2);
  assert.equal(nextOption(OPTS, 2, 1), 3);
  assert.equal(nextOption(OPTS, 3, 1), 0);
  assert.equal(nextOption(OPTS, 0, -1), 3);
  assert.equal(nextOption(OPTS, 2, -1), 0);
  assert.equal(firstOption(OPTS), 0);
  assert.equal(lastOption(OPTS), 3);
  assert.equal(firstOption([{ value: 'x', disabled: true }]), -1);
  assert.equal(nextOption([], 0, 1), -1);
});

test('Dropdown is a Popover with tip={false}, width="fit", role=listbox, no place() of its own', () => {
  assert.match(markup, /import Popover from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Popover\.svelte'/);
  assert.match(markup, /tip=\{false\}/);
  assert.match(markup, /width="fit"/);
  assert.match(markup, /align = 'start'/);
  assert.match(markup, /role="listbox"/);
  assert.match(markup, /role="option"/);
  assert.match(rowMarkup, /aria-selected=\{on\}/);
  assert.match(markup, /aria-activedescendant/);
  assert.doesNotMatch(markup, /function place\s*\(/);
  assert.doesNotMatch(markup, /showPopover/);
  assert.doesNotMatch(markup, /popover="manual"/);
  // the shell is presentation; the listbox is the list
  assert.match(markup, /role="presentation"/);
});

test('arrow, Home and End keys move the active row while the list is open', () => {
  assert.match(markup, /onkeydown=\{onkey\}/);
  assert.match(markup, /'ArrowDown'/);
  assert.match(markup, /'ArrowUp'/);
  assert.match(markup, /'Home'/);
  assert.match(markup, /'End'/);
  assert.match(markup, /nextOption\(/);
  assert.match(markup, /firstOption\(/);
  assert.match(markup, /lastOption\(/);
  // Home / End stay with a search field (caret), not the list
  assert.match(markup, /inField/);
  assert.match(markup, /input, textarea/);
});

test('the tick is pinned to the right edge of every row, a reserved 12px slot hidden when not selected', () => {
  // markup: the check comes after the label, never inside the option snippet
  const row = rowMarkup;
  const checkAt = row.indexOf('option-row__check');
  const labAt = row.indexOf('option-row__lab');
  assert.ok(labAt >= 0 && checkAt > labAt, 'the tick follows the label, at the right edge');
  assert.match(row, /fa-check option-row__check/);
  assert.match(row, /!on && 'is-off'/);
  assert.match(styles, /\.option-row__check\s*\{[^}]*width:\s*12px/);
  assert.match(styles, /\.option-row__check[\s\S]*?&\.is-off\s*\{\s*visibility:\s*hidden/);
  assert.match(styles, /\.option-row__lab\s*\{[^}]*flex:\s*1/);
  // ellipsis so a long option does not wrap past 32px
  assert.match(styles, /text-overflow:\s*ellipsis/);
  assert.match(styles, /min-height:\s*var\(--size-control\)/);
});

test('the selected row uses the solid --c-dropdown-on tint (#14272d), not an opacity', () => {
  assert.match(tokens, /--c-dropdown-on:\s*#14272d;/);
  assert.match(styles, /&\.is-on\s*\{\s*background:\s*var\(--c-dropdown-on\)/);
  assert.doesNotMatch(styles, /opacity:/);
  // the tick is the accent
  assert.match(styles, /\.option-row__check\s*\{[^}]*color:\s*var\(--c-accent\)/);
});

test('width="fit" is at least the trigger, as wide as the content, at most the pane minus 16px', () => {
  // a 109px trigger, 236px of content, a 400px pane: 236
  const maxW = popoverMaxWidth({ width: 400 }, 8);
  assert.equal(maxW, 384);
  assert.equal(popoverWidth({ width: 'fit', triggerW: 109, contentW: 236, maxW }), 236);
  // a wide trigger: at least the trigger
  assert.equal(popoverWidth({ width: 'fit', triggerW: 300, contentW: 180, maxW }), 300);
  // a wide list in a 400px pane: clamped to pane − 16
  assert.equal(popoverWidth({ width: 'fit', triggerW: 109, contentW: 520, maxW }), 384);
  // in a 320px dialog: clamp to the dialog, not the window
  const dialog = popoverMaxWidth({ left: 40, right: 360, width: 320 }, 8);
  assert.equal(dialog, 304);
  assert.equal(popoverWidth({ width: 'fit', triggerW: 288, contentW: 500, maxW: dialog }), 304);
});

test('align=end pins the list to the trigger\'s right edge, then stays 8px inside the pane', () => {
  const box = { left: 16, right: 416, width: 400 };
  // compact 104px trigger at x=292, list 236px: right edges line up (292+104-236=160)
  assert.equal(
    popoverLeft({ align: 'end', triggerLeft: 292, triggerW: 104, w: 236, box, edge: 8 }),
    160,
  );
  // a list that would run past the pane is clamped 8px in
  assert.equal(
    popoverLeft({ align: 'end', triggerLeft: 350, triggerW: 104, w: 236, box, edge: 8 }),
    416 - 8 - 236,
  );
});

test('Dropdown has header and option snippets for Select\'s search and custom row content', () => {
  assert.match(markup, /option,/);
  assert.match(markup, /header,/);
  assert.match(rowMarkup, /\{@render option\(item, on\)\}/);
  assert.match(markup, /\{@render header\(\)\}/);
  assert.match(markup, /pinned/);
  assert.match(markup, /groups/);
});

test('the option row styles live in OptionRow only: no second hand-written copy', async () => {
  const dir = 'src/editor/svelte/';
  const copies = svelteNames()
    .filter((f) => f.endsWith('.svelte') && f !== 'controls/OptionRow.svelte')
    .filter((f) => /\.option-row__opt\s*\{/.test(read(dir + f)));
  assert.deepEqual(copies, [], `${copies.join(', ')} restyle the option row: use OptionRow`);
});
