// A field's label: one gap to its control (--gap-label), its unsaved dot only by its own label,
// the List's Source label inside its field
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { svelteNames } from './helpers/svelte-files.mjs';

const read = (f) => readFileSync(f, 'utf8');
const DIR = 'src/editor/svelte/';
const sources = svelteNames()
  .filter((f) => f.endsWith('.svelte'))
  .map((f) => [f, read(DIR + f)]);
const tokens = read('src/editor/styles/_tokens.scss');
const editor = read('src/editor/styles/editor.scss');

test('the label gap is one token: a label row → its control, the same everywhere', () => {
  assert.match(tokens, /--gap-label: var\(--space-2\);/);
  // #46: the field's flex gap is the one space between label, control, help and error
  assert.match(editor, /\.field \{[^}]*gap: var\(--gap-label\);/);
  assert.doesNotMatch(editor, /\.field__label \{[^}]*margin-bottom/);
  assert.doesNotMatch(editor, /\.field__help \{[^}]*margin-top/);
  assert.doesNotMatch(editor, /\.f__top \{/);
  // no component sets its own: .field__label margin-bottom is the token's, or 0 where the
  // label row is made as tall as the control row
  for (const [f, s] of sources) {
    for (const m of s.matchAll(/\.field__label\)?\s*\{([^}]*)\}/g)) {
      const margin = m[1].match(/margin-bottom:\s*([^;]+);/);
      if (margin)
        assert.ok(
          margin[1] === 'var(--gap-label)' || margin[1] === '0',
          `${f}: .field__label margin-bottom ${margin[1]}`,
        );
    }
  }
  // the Scroll backdrop's switches are label-row actions of a Field: no taller row of their own
  assert.doesNotMatch(read(DIR + 'content/ScrollBackdrop.svelte'), /min-height: calc\(24px/);
  assert.doesNotMatch(read(DIR + 'fields/ColorElement.svelte'), /\.field__label \{/);
});

test("a hidden pane that stays laid out hides all of it: an unsaved dot's visible can't show through", () => {
  // .field.is-unsaved > .field__label::after sets visibility: visible, which beats a parent's hidden
  // (the Layout tab's dots appeared over the Content tab)
  const insp = read(DIR + 'widgets/WidgetInspector.svelte');
  const rule = insp.match(/\.widget-inspector__pane\.is-hidden \{([^}]*)\}/)?.[1] || '';
  assert.match(rule, /visibility: hidden;/);
  assert.match(rule, /opacity: 0;/);
  assert.match(insp, /inert=\{tab !== 'layout'\}/);
  assert.match(insp, /inert=\{tab !== 'content'\}/);
});

test("the List's Source label is its field's own: one label-to-buttons gap", () => {
  const ws = read(DIR + 'widgets/WidgetSource.svelte');
  const lead = read(DIR + 'widgets/ListLead.svelte');
  // the label inside the .field, before the buttons, whatever the caller (the List passes its tip)
  assert.match(ws, /<Field label="Source">\s*\{#snippet tip\(\)\}/);
  assert.ok(ws.indexOf('<Field label="Source">') < ws.indexOf('<SegmentedControl'));
  assert.match(ws, /\{@render tip_\(\)\}/);
  assert.doesNotMatch(ws, /is-seg-only/);
  // not a separate row above it (the stack's gap came on top of the label's)
  assert.doesNotMatch(lead, /list-lead__source-head/);
  assert.doesNotMatch(lead, /<span class="field__label"\s*>Source</);
});
