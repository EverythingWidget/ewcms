// One name per thing in the editor's labels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sveltePath } from './helpers/svelte-files.mjs';
const src = (f) => readFileSync(new URL(`../${sveltePath(f)}`, import.meta.url), 'utf8');

test('names: Auto height in both places, Edit text on the widget, Templates', () => {
  assert.match(src('widgets/WidgetLayout.svelte'), /text: 'Auto height',\s*icon: 'up-down'/);
  assert.match(src('widgets/WidgetToolbar.svelte'), /label="Auto height"/);
  assert.match(src('widgets/WidgetToolbar.svelte'), /<span>Edit text<\/span>/);
  assert.match(src('templates/TemplateActions.svelte'), /template editor \(Templates\)/);
});
