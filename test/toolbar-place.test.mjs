// Where the widget toolbar goes (src/editor/toolbar-place.svelte.js): it follows the selected widget in
// the preview and sits above it, below it, or inside it when neither fits.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barPlace, widgetBox } from '../src/editor/toolbar-place.svelte.js';
import { previewDoc, box } from './helpers/toolbar-preview.mjs';

globalThis.CSS ??= { escape: (s) => s };

test('the widget in the stage: the frame offset plus its own, and the frame edges', () => {
  const r = widgetBox(previewDoc(), 'wdg-a');
  assert.deepEqual(r.box, {
    x: 110,
    y: 240,
    w: 400,
    h: 100,
    frameTop: 40,
    frameBottom: 640,
    frameLeft: 80,
    frameRight: 880,
  });
  assert.deepEqual(r.place, { col: 3, span: 60, row: 5, rows: 8 });
  assert.equal(r.dragging, false);
  assert.equal(r.moving, false);
});

test("a template's widget (data-tw) is found too", () => {
  assert.equal(widgetBox(previewDoc({ template: true }), 'wdg-a').box.x, 110);
});

test('no widget, or no stage: nothing to place the bar on', () => {
  assert.equal(widgetBox(previewDoc(), 'wdg-zzz'), null);
  const doc = previewDoc();
  doc.defaultView.frameElement.parentElement = null;
  assert.equal(widgetBox(doc, 'wdg-a'), null);
});

test('a drag or resize held: dragging; a move of the widget: moving too', () => {
  const resize = widgetBox(previewDoc({ hold: 'resize' }), 'wdg-a');
  assert.equal(resize.dragging, true);
  assert.equal(resize.moving, false);
  const move = widgetBox(previewDoc({ hold: 'move' }), 'wdg-a');
  assert.equal(move.dragging, true);
  assert.equal(move.moving, true);
});

test('the bar sits above the widget when there is room', () => {
  assert.deepEqual(barPlace(box(), 300), { x: 110, y: 176, flip: false, side: 'above' });
});

test('no room above: below the widget, flipped', () => {
  assert.deepEqual(barPlace(box({ y: 60 }), 300), { x: 110, y: 188, flip: true, side: 'below' });
});

test('no room above or below: inside the widget, near its top', () => {
  assert.deepEqual(barPlace(box({ y: 60, h: 560 }), 300), { x: 110, y: 68, flip: false, side: 'inside' });
});

test('the bar stays inside the frame sideways', () => {
  assert.equal(barPlace(box({ x: 850 }), 300).x, 572); // 880 - 8 - 300
  assert.equal(barPlace(box({ x: 10 }), 300).x, 88); // 80 + 8
});

test('no box: no place', () => {
  assert.equal(barPlace(null, 300), null);
});
