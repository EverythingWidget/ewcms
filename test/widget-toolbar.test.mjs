// The widget toolbar: its buttons and order, collapsing by the preview width, its menus, drags.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { widgetBox } from '../src/editor/toolbar-place.svelte.js';
import { previewDoc } from './helpers/toolbar-preview.mjs';


test('the toolbar stays mounted while a widget is dragged', () => {
  // shown hides it with a class (is-hidden), it is not removed
  assert.equal(widgetBox(previewDoc({ hold: 'resize' }), 'wdg-a').dragging, true);
});

test("a press on a widget's body hides the toolbar in place; a resize keeps it", () => {
  assert.equal(widgetBox(previewDoc({ hold: 'move' }), 'wdg-a').moving, true);
  assert.equal(widgetBox(previewDoc({ hold: 'resize' }), 'wdg-a').moving, false);
});

