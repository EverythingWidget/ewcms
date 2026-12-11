// Hover: a panel row outlines its widget or section in the preview, and the preview lights the row.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (f) => readFileSync(new URL(`../src/editor/${f}`, import.meta.url), 'utf8');

test('row hover outlines the widget in the preview, and the preview lights the row', () => {
  const ov = src('overlay.js');
  assert.match(ov, /ui\.hot\?\.from === 'panel' \? widgetEl\(ui\.hot\.id\)/);
  assert.match(ov, /hotWidget\(id, 'preview'\)/);
  assert.match(src('svelte/state/ui.svelte.js'), /ui\.hot = \{ id, from \}/);
  const card = src('svelte/sections/SectionCard.svelte');
  assert.match(card, /hotWidget\(widget\.id, 'panel'\)/);
  assert.match(src('svelte/widgets/WidgetRow.svelte'), /hot && 'is-hot'/);
});
