import { shownPlace } from './widget-tag.js';

/**
 * Where the selected widget `id` is in the preview, in the stage's pixels (the frame's offset plus
 * the widget's), with the frame's edges, its grid place and whether a drag or move is held.
 * null: the widget or the stage isn't there.
 */
export function widgetBox(doc, id) {
  const frame = doc?.defaultView?.frameElement;
  const el =
    doc?.querySelector(`[data-tw="${CSS.escape(id)}"]`) ||
    doc?.querySelector(`[data-widget="${CSS.escape(id)}"]`);
  const stage = frame?.parentElement;
  if (!el || !stage) return null;
  const r = el.getBoundingClientRect();
  const f = frame.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  const box = {
    x: Math.round(f.left - s.left + r.left),
    y: Math.round(f.top - s.top + r.top),
    w: Math.round(r.width),
    h: Math.round(r.height),
    frameTop: Math.round(f.top - s.top),
    frameBottom: Math.round(f.bottom - s.top),
    frameLeft: Math.round(f.left - s.left),
    frameRight: Math.round(f.right - s.left),
  };
  const hold = doc.documentElement.getAttribute('data-flow-hold');
  return {
    box,
    place: shownPlace(el, doc.defaultView),
    dragging: hold !== null,
    moving: hold === 'move',
  };
}

const BAR_H = 40;
const CIRCLE_CLEAR = 24;

/** Where the bar of width `barW` goes for a widget box: above it, below it, or inside it. */
export function barPlace(box, barW) {
  if (!box) return null;
  const x = Math.min(
    Math.max(box.x, box.frameLeft + 8),
    Math.max(box.frameLeft + 8, box.frameRight - 8 - barW),
  );
  const gap = CIRCLE_CLEAR;
  const above = box.y - BAR_H - gap;
  const below = box.y + box.h + gap + 4;
  let y;
  let flip = false;
  let side = 'inside';
  if (above >= box.frameTop + 8) {
    y = above;
    side = 'above';
  } else if (below + BAR_H <= box.frameBottom - 8) {
    y = below;
    flip = true;
    side = 'below';
  } else y = Math.max(box.frameTop + 8, box.y + 8);
  return { x, y, flip, side };
}
