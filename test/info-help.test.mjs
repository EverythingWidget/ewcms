// InfoHelp (i) beside settings: Source, section Height / Width, Curtain, and the v0.8 audit's
// tips (grid, Size, links, Desktop / Phone, Template, Role, When a value is missing).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sveltePath } from './helpers/svelte-files.mjs';

const src = (f) => readFileSync(new URL(`../${sveltePath(f)}`, import.meta.url), 'utf8');

test('InfoHelp: 16px circle, 11px icon, the surface roles, a 232px Popover tone=info', () => {
  const s = src('controls/InfoHelp.svelte');
  assert.match(s, /width: 16px;\s*height: 16px;/);
  assert.match(s, /font-size: var\(--fs-sm\)/); // 11px
  assert.doesNotMatch(s, /ih-bg|\bbg\b =/, 'no bg prop');
  assert.match(s, /import Popover from '(?:\.\/|\.\.\/(?:[\w-]+\/)*)Popover\.svelte'/);
  assert.match(s, /tone="info"/);
  assert.match(s, /width=\{232\}/);
  assert.doesNotMatch(s, /function place\(/);
  assert.doesNotMatch(s, /info-help__note/);
  assert.doesNotMatch(s, /popover="manual"/);
});

test("the help note: Popover tone=info, the help-note tokens, no hard-coded hex, typography stays", () => {
  const t = readFileSync(new URL('../src/editor/styles/_tokens.scss', import.meta.url), 'utf8');
  assert.match(t, /--c-help-note: #16202e;/);
  assert.match(t, /--c-help-note-ring: #26324a;/);
  assert.match(t, /--c-text: var\(--sand-50\);/);
  assert.match(t, /--sand-50: #f2efe9;/);
  const s = src('controls/InfoHelp.svelte');
  assert.match(s, /tone="info"/);
  assert.doesNotMatch(s, /#16202[eE]|#26324[aA]/);
  assert.doesNotMatch(s, /--shadow-pop|--c-help-note-ring|@include surface/);
  const pov = src('controls/Popover.svelte');
  assert.match(pov, /@include surface\(var\(--c-help-note\)/);
  assert.match(pov, /--pov-ring: var\(--c-help-note-ring\)/);
  assert.doesNotMatch(pov, /#16202[eE]|#26324[aA]/);
});

test('placed on Source, Height / Width and the Curtain', () => {
  const ws = src('widgets/WidgetSource.svelte');
  // Field's tip snippet: its InfoHelp reads "About Source"
  assert.match(ws, /<Field label="Source">\s*\{#snippet tip\(\)\}/);
  // a single-item widget's options: From URL, Item, None (All and Custom are the List's)
  assert.match(ws, /<b>Item<\/b>: one entry you pick/);
  assert.doesNotMatch(ws, /<b>All<\/b>|<b>Custom<\/b>/);
  const ss = src('sections/SectionSettings.svelte');
  assert.match(ss, /label=\{title\}[\s\S]*\{#snippet tip\(\)\}/);
  assert.match(ss, /<b>Width<\/b>/);
  assert.match(
    src('animations/EntrancePageCurtain.svelte'),
    /<b>Curtain<\/b>: a panel that covers the screen/,
  );
});

test('the audit tips: each in an existing row, with its label', () => {
  const lead = src('widgets/ListLead.svelte');
  // the List's Source tip: WidgetSource's label shows it (tip), a row inside its own field
  assert.match(lead, /\{#snippet tip\(\)\}\s*<b>Source<\/b>[\s\S]*<b>From URL<\/b>[\s\S]*<b>A source<\/b>/);
  assert.match(lead, /\{tip\}/);
  assert.match(lead, /\{#snippet tip\(\)\}A <b>List<\/b> shows one copy of its template/);
  assert.match(lead, /<b>Template<\/b>: how each item looks/);
  assert.match(
    src('widgets/WidgetToolbar.svelte'),
    /<InfoHelp label="About the grid"[\s\S]*120 columns wide on Desktop, 60 on Phone/,
  );
  assert.match(src('widgets/WidgetToolbar.svelte'), /<InfoHelp label="About Size"/);
  assert.match(
    src('widgets/WidgetLayout.svelte'),
    /Free \(not linked\)\{\/if\}<InfoHelp\s+label="About links"/,
  );
  assert.match(src('shell/App.svelte'), /<InfoHelp label="About Desktop and Phone"/);
  assert.match(src('templates/TemplateWidgetFields.svelte'), /<b>Role<\/b>: this widget’s name/);
  // a page widget's Hide when missing and a template widget's When a value is missing: one MissingField
  assert.match(src('fields/MissingField.svelte'), /<b>Inherit<\/b>/);
  assert.match(
    src('fields/MissingField.svelte'),
    /\{#if inherit\}[\s\S]*<b>When a value is missing<\/b>[\s\S]*\{:else\}[\s\S]*<b>Hide when missing<\/b>/,
  );
  assert.match(src('templates/TemplateWidgetFields.svelte'), /<MissingField[^>]*\binherit\b/);
  assert.match(src('fields/GroupFields.svelte'), /<MissingField/);
  // Field: the tip in its label row, after the label
  assert.match(
    src('fields/Field.svelte'),
    /\{#if tip\}<InfoHelp\s+label="About \{label\}">\{@render tip\(\)\}/,
  );
});

test('G19: the grid tip says Shift+Arrow pushes the linked widgets below', () => {
  const tb = src('widgets/WidgetToolbar.svelte');
  assert.match(tb, /<b>Shift\+Arrow<\/b> also pushes the linked widgets below/);
});
