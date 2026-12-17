import { shownPlace } from './widget-tag.js';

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
    // + the frame's border: r is relative to the frame's content box, f.left/top to its border box
    x: Math.round(f.left - s.left + (frame.clientLeft || 0) + r.left),
    y: Math.round(f.top - s.top + (frame.clientTop || 0) + r.top),
    w: Math.round(r.width),
    h: Math.round(r.height),
    frameTop: Math.round(f.top - s.top + (frame.clientTop || 0)),
    frameBottom:
      Math.round(f.top - s.top + (frame.clientTop || 0)) +
      (frame.clientHeight ?? f.bottom - f.top - 2 * (frame.clientTop || 0)),
    frameLeft: Math.round(f.left - s.left + (frame.clientLeft || 0)),
    frameRight: Math.round(f.right - s.left - (frame.clientLeft || 0)),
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

export function barPlace(box, barW, barH) {
  if (!box) return null;
  const h = barH || BAR_H;
  const x = Math.min(
    Math.max(box.x, box.frameLeft + 8),
    Math.max(box.frameLeft + 8, box.frameRight - 8 - barW),
  );
  const gap = CIRCLE_CLEAR;
  const above = box.y - h - gap;
  const below = box.y + box.h + gap + 4;
  let y;
  let flip = false;
  let side = 'inside';
  if (above >= box.frameTop + 8) {
    y = above;
    side = 'above';
  } else if (below + h <= box.frameBottom - 8) {
    y = below;
    flip = true;
    side = 'below';
  } else y = Math.max(box.frameTop + 8, box.y + 8);
  return { x, y, flip, side };
}

export function trackWidget(getBridge, id) {
  const t = $state({ box: null, place: null, dragging: false, moving: false });
  $effect(() => {
    const wid = id();
    const bridge = getBridge();
    if (!wid) return void (t.box = null);
    const tick = () => {
      const r = widgetBox(bridge.doc, wid);
      if (!r) return void (t.box = null);
      if (!t.box || Object.keys(r.box).some((k) => r.box[k] !== t.box[k])) t.box = r.box;
      const p = r.place;
      if (!t.place || ['col', 'span', 'row', 'rows'].some((k) => p[k] !== t.place[k])) t.place = p;
      if (r.dragging !== t.dragging) t.dragging = r.dragging;
      if (r.moving !== t.moving) t.moving = r.moving;
    };
    tick();
    return bridge.onFrame(tick);
  });
  return t;
}
