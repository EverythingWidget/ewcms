// One settings pop-up. A widget's and a section's settings are both SettingsPopup.svelte: its
// place, drag, header, Locate, ×, the line to its card, its 380px and its colours exist there and
// nowhere else. WidgetPopup / SectionPopup only supply what goes inside. (Like field-unify,
// segmented-unify, switch-unify, hint-unify.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { POP_W } from '../src/editor/widget-popup.js';

const dir = new URL('../src/editor/svelte/', import.meta.url);
const read = (f) => readFileSync(new URL(f, dir), 'utf8');
const files = readdirSync(dir).filter((f) => f.endsWith('.svelte'));
const CALLERS = ['WidgetPopup.svelte', 'SectionPopup.svelte', 'CustomCodeSlots.svelte'];
const shell = read('SettingsPopup.svelte');
const code = (s) => s.replace(/<!--[\s\S]*?-->/g, '');
const style = (s) => s.slice(s.indexOf('<style')).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');

test('all settings pop-ups are SettingsPopup, one tone each', () => {
  assert.match(code(read('WidgetPopup.svelte')), /<SettingsPopup\s+tone="widget"/);
  assert.match(code(read('SectionPopup.svelte')), /<SettingsPopup\s+tone="section"/);
  assert.equal(
    files.filter((f) => /<SettingsPopup[\s>]/.test(code(read(f)))).length,
    CALLERS.length,
    'nothing else draws a settings pop-up',
  );
});

test('no second drag, placement, header, Locate or close: the callers only supply content', () => {
  for (const f of CALLERS) {
    const s = code(read(f));
    assert.doesNotMatch(
      s,
      /setPointerCapture|onpointerdown|clampPos|popup\.(place|drag)\(|position: fixed|use:portal|@attach|fa-xmark|fa-location-crosshairs|<header|locate\(|onkeydown|Escape/,
      `${f} has its own pop-up chrome`,
    );
    assert.doesNotMatch(s, /PopupConnector/, `${f}: the pop-up draws the line`);
  }
  // the pieces are in the one component
  for (const needle of [
    'setPointerCapture',
    'popup.drag(',
    'popup.place(',
    'clampPos',
    'icon="xmark"',
    'icon="location-crosshairs"',
    'locate(bridge, id)',
    "e.key !== 'Escape'",
    '<PopupConnector kind={tone} {id} />',
  ])
    assert.ok(shell.includes(needle), `SettingsPopup has ${needle}`);
  // and nobody else places or drags a pop-up (the panel only makes the state)
  for (const f of files.filter((f) => f !== 'SettingsPopup.svelte'))
    assert.doesNotMatch(code(read(f)), /popup\.(place|drag)\(/, f);
});

test('the old class names are gone: one set of .spop classes', () => {
  for (const f of files) assert.doesNotMatch(read(f), /\bwpop\b|wpop__/, f);
  for (const f of ['../keys.js', '../main.js', '../styles/editor.scss'])
    assert.doesNotMatch(read(f), /\bwpop\b|wpop__/, f);
  assert.doesNotMatch(read('ContentPanel.svelte'), /PopupConnector/);
  assert.match(shell, /class=\{\['spop', `spop--\$\{tone\}`/);
});

test('no hand-written colour in the pop-up chrome: surfaces and tokens only', () => {
  for (const f of ['SettingsPopup.svelte', ...CALLERS])
    assert.doesNotMatch(read(f), /#[0-9a-fA-F]{3,8}\b/, `${f}: a hex colour`);
  const css = style(shell);
  assert.doesNotMatch(css, /rgba?\(|opacity/, 'no raw colour, no real opacity');
  assert.match(css, /\.spop--widget \{\s*@include surface\(\s*var\(--c-widget-card\)/);
  assert.match(css, /\.spop--section \{\s*@include surface\(var\(--c-card\)/);
  assert.match(css, /--shadow-pop-widget/);
  assert.match(css, /--shadow-pop-section/);
});

test('both are as wide as POP_W (380px), set once', () => {
  assert.equal(POP_W, 380);
  assert.equal(
    [...style(shell).matchAll(/width: (\d+)px/g)].filter((m) => m[1] === '380').length,
    1,
  );
  assert.doesNotMatch(style(shell), /width: 360px/);
  for (const f of CALLERS) assert.doesNotMatch(style(read(f)), /width:\s*\d+px/, f);
});
