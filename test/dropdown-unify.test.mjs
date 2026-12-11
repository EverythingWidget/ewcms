// One dropdown: Select and the widget toolbar's Style list use Dropdown (Popover
// shell, tip={false}, width="fit"). Their own place() / .select__list / Style list
// shells are gone. Behaviour: test/dropdown.test.mjs (keys, tick on the right
// edge, width="fit", align=end) and the wiring below.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { svelteNames } from './helpers/svelte-files.mjs';

const read = (f) => readFileSync(f, 'utf8');
const DIR = 'src/editor/svelte/';
const sources = svelteNames()
  .filter((f) => f.endsWith('.svelte'))
  .map((f) => [f, read(DIR + f)]);
const markup = (s) => s.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '');
const styles = (s) =>
  (s.match(/<style[\s\S]*?<\/style>/) || [''])[0]
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const sel = read(DIR + 'controls/Select.svelte');
const bar = read(DIR + 'widgets/WidgetToolbar.svelte');
const dd = read(DIR + 'controls/Dropdown.svelte');
const pop = read(DIR + 'controls/Popover.svelte');

test('Select is a Dropdown: compact align=end, no place() or .select__list shell', () => {
  const m = markup(sel);
  assert.match(m, /import Dropdown from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Dropdown\.svelte'/);
  assert.match(m, /align=\{compact \? 'end' : 'start'\}/);
  assert.doesNotMatch(m, /function place\s*\(/);
  assert.doesNotMatch(m, /function show\s*\(/);
  assert.doesNotMatch(m, /showPopover/);
  assert.doesNotMatch(m, /hidePopover/);
  assert.doesNotMatch(m, /popover="manual"/);
  assert.doesNotMatch(m, /class="select__list"/);
  assert.doesNotMatch(m, /select__list--search/);
  assert.doesNotMatch(styles(sel), /\.select__list\s*\{/);
  // combobox, type-ahead, search, groups stay local
  assert.match(m, /role="combobox"/);
  assert.match(m, /function typeAhead/);
  assert.match(m, /search = ''/);
  assert.match(m, /class="select__input"/);
  assert.match(m, /pinned/);
  assert.match(m, /groups=\{rest\}/);
});

test("the Style list is a Dropdown: typography in the option snippet, tick on the right edge, no list shell", () => {
  const m = markup(bar);
  assert.match(m, /import Dropdown from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Dropdown\.svelte'/);
  assert.match(m, /options=\{styleOptions\}/);
  assert.match(m, /\{#snippet option\(o\)\}/);
  assert.match(m, /widget-toolbar__style--\$\{o\.value\}/);
  assert.doesNotMatch(m, /styleMenu/);
  assert.doesNotMatch(m, /class="widget-toolbar__menu"/);
  assert.doesNotMatch(m, /widget-toolbar__check/);
  assert.doesNotMatch(m, /role="listbox"/); // the listbox is Dropdown's
  // link and property menus stay on .widget-toolbar__pop
  assert.match(m, /<LinkField[^>]*apply="Link"/);
  assert.match(m, /open === 'property'/);
  assert.match(styles(bar), /\.widget-toolbar__pop\s*\{/);
});

test('Dropdown measures against the dialog it is in (the pane), not the window', () => {
  // Select in a dialog: the Popover already takes the anchor's [role="dialog"] as
  // the left/right pane; Select no longer places against innerWidth / innerHeight
  assert.match(pop, /closest\('\[role="dialog"\]'\)/);
  assert.match(markup(dd), /width="fit"/);
  assert.doesNotMatch(markup(sel), /innerWidth/);
  assert.doesNotMatch(markup(sel), /innerHeight/);
  assert.doesNotMatch(markup(sel), /innerHeight - r/);
});

test('no other component writes an option-list shell of its own (place(), .select__list, a Style listbox pop)', () => {
  for (const [f, s] of sources) {
    if (f === 'controls/Dropdown.svelte' || f === 'controls/Popover.svelte') continue;
    const m = markup(s);
    const css = styles(s);
    assert.doesNotMatch(m, /class="select__list"/, `${f}: .select__list`);
    assert.doesNotMatch(m, /class=\{\['select__list'/, `${f}: .select__list`);
    assert.doesNotMatch(css, /\.select__list\s*\{/, `${f}: a .select__list rule`);
    assert.doesNotMatch(m, /class="widget-toolbar__menu"/, `${f}: .widget-toolbar__menu (the old Style list shell)`);
    // a listbox that places itself (fixed / popover=manual): not an in-flow list such as Add widget
    const lists = /role="listbox"/.test(m);
    const shells = /popover="manual"/.test(m) || /position:\s*fixed/.test(css);
    assert.ok(!lists || !shells, `${f}: a hand-written floating listbox shell`);
  }
});
