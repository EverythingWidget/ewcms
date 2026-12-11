// A widget picked in the preview: what its tab says, typing into a Text, Add widget, an image
// shown at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = (f) => readFileSync(new URL(`../src/editor/svelte/${f}`, import.meta.url), 'utf8');

test("a Text's Content tab says its words are typed in the preview (F06, F15)", () => {
  // the Text type's hint (its declaration), shown first in the Content tab
  assert.match(
    src('widgets/WidgetInspector.svelte'),
    /\{#if type\.hint\}\s*<Hint data-text-hint>\{type\.hint\}<\/Hint>/,
  );
  const textType = readFileSync(new URL('../src/widgets/text/index.js', import.meta.url), 'utf8');
  assert.match(
    textType,
    /hint:\s*'Type the text in the preview: with the widget picked, just type/,
  );
  assert.match(src('widgets/WidgetSource.svelte'), /<b>None<\/b>: only\s+what you type/);
  assert.match(src('fields/MissingField.svelte'), /<b>Hide when missing<\/b>: on the published page, leave this widget out/);
});

test('a picked Text widget: Enter or a character typed edits its text (F45, F54)', () => {
  const keys = readFileSync(new URL('../src/editor/keys.js', import.meta.url), 'utf8');
  assert.match(
    keys,
    /if \(bridge\.editWidget\(selectedIds\(ui\)\[0\], typed\)\) e\.preventDefault\(\);/,
  );
  const bridge = readFileSync(new URL('../src/editor/preview-edit.js', import.meta.url), 'utf8');
  assert.match(bridge, /if \(typed\) doc\.execCommand\('insertText', false, typed\);/);
  // the preview's keys reach it (not the browser) when not typing
  assert.match(keys, /\(\(e\.key === 'Enter' \|\| e\.key\.length === 1\) &&/);
});

test('a picked widget has Add widget (to its section) next to its actions (F59)', () => {
  const t = src('sections/SectionToolbar.svelte');
  assert.match(
    t,
    /label="Add widget to this section"[\s\S]*onclick=\{\(\) => onadd\(addOnly \? 0 : group\.at\)\}/,
  );
});

test('an image picked renders its widget again: its <img> shows at once (F75)', () => {
  assert.match(
    src('dialogs/MediaDialog.svelte'),
    /live\.store\.set\(pick\.file, pick\.ptr, key, \{ source: 'panel', structure: true \}\);/,
  );
  assert.match(src('fields/GroupFields.svelte'), /const structure =\s+f\.type === 'image' \|\|/);
});
