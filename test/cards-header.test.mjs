// A section card's header is as high as a widget's row (48px), and a widget row has no empty
// chevron column (a fake gap before its title). Both are looks, so the guard reads the sources.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sveltePath } from './helpers/svelte-files.mjs';

const src = (f) => readFileSync(new URL(`../${sveltePath(f)}`, import.meta.url), 'utf8');
const css = (s) => s.slice(s.indexOf('<style')).replace(/\/\/[^\n]*/g, '');
const rule = (s, sel) => {
  const i = s.indexOf(sel);
  assert.ok(i >= 0, `${sel} is there`);
  return s.slice(i, s.indexOf('}', i));
};

test('a widget row has the chevron column only when it has animated elements', () => {
  const row = src('widgets/WidgetRow.svelte');
  const markup = row.slice(0, row.indexOf('<style')).replace(/<!--[\s\S]*?-->/, '');
  // the span is inside the elements check and nowhere else: no elements, no column, no gap
  const at = markup.indexOf('<span class="widget-row__disclosure">');
  assert.ok(at > 0);
  assert.match(markup.slice(0, at), /\{#if motion\?\.elements\}\s*$/);
  assert.equal((markup.match(/widget-row__disclosure/g) || []).length, 1);
  assert.match(
    markup.slice(at),
    /^[\s\S]*?<button[\s\S]*?aria-expanded=\{motion\.expanded\}[\s\S]*?<\/span>/,
  );
  // the column keeps its 16px for the chevron, the title follows the grip with nothing between
  assert.match(rule(css(row), '.widget-row__disclosure {'), /width: 16px;/);
});
