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
  assert.deepEqual(barPlace(box({ y: 60, h: 560 }), 300), {
    x: 110,
    y: 68,
    flip: false,
    side: 'inside',
  });
});

test('the bar stays inside the frame sideways', () => {
  assert.equal(barPlace(box({ x: 850 }), 300).x, 572); // 880 - 8 - 300
  assert.equal(barPlace(box({ x: 10 }), 300).x, 88); // 80 + 8
});

test('no box: no place', () => {
  assert.equal(barPlace(null, 300), null);
});

// #132: a two-row bar on phone is taller; above/below use its real height
const TALL = 76;

test('#132 a taller bar above the widget uses its real height: it ends above the widget and stays in the frame', () => {
  const b = box();
  const p = barPlace(b, 300, TALL);
  assert.equal(p.side, 'above');
  assert.ok(p.y + TALL <= b.y, `the bar ends at ${p.y + TALL}, the widget starts at ${b.y}`);
  assert.ok(p.y >= b.frameTop, 'the bar stays inside the frame');
});

test('#132 a taller bar with no room above goes below the widget, using its real height', () => {
  // room above for a one-row bar (40), not for a two-row one (76)
  const b = box({ y: 120 });
  assert.equal(barPlace(b, 300).side, 'above');
  const p = barPlace(b, 300, TALL);
  assert.equal(p.side, 'below');
  assert.ok(p.y >= b.y + b.h, `the bar starts at ${p.y}, the widget ends at ${b.y + b.h}`);
  assert.ok(p.y + TALL <= b.frameBottom, 'the bar stays inside the frame');
});

test('#132 a taller bar with no room above, and no room below for its real height, goes inside', () => {
  // room below for a one-row bar (40) but not for a two-row one (76): it must not go below and leave the frame
  const b = box({ y: 60, h: 490 });
  assert.equal(barPlace(b, 300).side, 'below');
  const p = barPlace(b, 300, TALL);
  assert.equal(p.side, 'inside');
  assert.ok(p.y >= b.frameTop && p.y + TALL <= b.frameBottom, 'the bar stays inside the frame');
});

test("#132 the bar's left edge equals the widget's left edge, with the frame's border counted", () => {
  const doc = previewDoc(); // the widget starts 30px into the frame
  const frame = doc.defaultView.frameElement;
  // a frame with a 2px border: its content box starts 2px inside its border box
  frame.clientLeft = 2;
  frame.clientTop = 2;
  frame.clientWidth = 796;
  frame.clientHeight = 596;
  const b = widgetBox(doc, 'wdg-a').box;
  // stage 20 + frame 80 + border 2 + widget 30
  assert.equal(b.x, 112);
  assert.equal(barPlace(b, 300).x, b.x);
});
