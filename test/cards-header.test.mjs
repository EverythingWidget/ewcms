// A section card's header is as high as a widget's row (48px), and a widget row has no empty
// chevron column (a fake gap before its title). Both are looks, so the guard reads the sources.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (f) => readFileSync(new URL(`../src/editor/svelte/${f}`, import.meta.url), 'utf8');
const css = (s) => s.slice(s.indexOf('<style')).replace(/\/\/[^\n]*/g, '');
const rule = (s, sel) => {
  const i = s.indexOf(sel);
  assert.ok(i >= 0, `${sel} is there`);
  return s.slice(i, s.indexOf('}', i));
};

test('a widget row has the chevron column only when it has animated elements', () => {
  const row = src('WidgetRow.svelte');
  const markup = row.slice(0, row.indexOf('<style')).replace(/<!--[\s\S]*?-->/, '');
  // the span is inside the elements check and nowhere else: no elements, no column, no gap
  const at = markup.indexOf('<span class="brow__disclosure">');
  assert.ok(at > 0);
  assert.match(markup.slice(0, at), /\{#if motion\?\.elements\}\s*$/);
  assert.equal((markup.match(/brow__disclosure/g) || []).length, 1);
  assert.match(
    markup.slice(at),
    /^[\s\S]*?<button[\s\S]*?aria-expanded=\{motion\.expanded\}[\s\S]*?<\/span>/,
  );
  // the column keeps its 16px for the chevron, the title follows the grip with nothing between
  assert.match(rule(css(row), '.brow__disclosure {'), /width: 16px;/);
});

test("a section card's header bar is 48px like a widget's row, the title centred", () => {
  const card = css(src('SectionCard.svelte'));
  const bar = rule(card, ':global(.collapsible[data-card] > .collapsible__bar) {');
  assert.match(bar, /min-height: 48px;/);
  assert.match(bar, /align-items: center;/);
  assert.match(bar, /padding: 0 var\(--space-3\);/);
  const head = rule(css(src('WidgetRow.svelte')), '.brow__head {');
  assert.equal(head.match(/min-height: (\d+)px/)[1], '48', "a widget row's head");
});

test("the 48px is the section card's alone: the default bar and the panels' sticky bars stay", () => {
  const col = css(src('Collapsible.svelte'));
  assert.doesNotMatch(rule(col, '.collapsible__bar {'), /min-height/);
  // the sticky bar of a panel's own section (Settings, Content) keeps its padding; a card's is its own
  const sticky = rule(
    col,
    ':global(.ed-body) > .collapsible:not([data-card]) > .collapsible__bar {',
  );
  assert.match(sticky, /padding: var\(--space-3\) var\(--space-2\) var\(--space-2\);/);
  assert.match(sticky, /margin-bottom: -8px;/);
  assert.match(
    rule(col, ':global(.ed-body) > .collapsible > .collapsible__bar {'),
    /position: sticky;/,
  );
  // no other file sizes a card's bar
  for (const f of ['TemplatePanel.svelte', 'SectionsList.svelte', 'ContentPanel.svelte'])
    assert.doesNotMatch(src(f), /collapsible__bar/, f);
});
