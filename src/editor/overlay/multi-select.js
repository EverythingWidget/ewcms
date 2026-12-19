export const NUDGE = 1;
export const NUDGE_BIG = 5;

export const selectedIds = (ui) =>
  ui.multi?.length ? [...ui.multi] : ui.widget ? [ui.widget] : [];

export function toggle(ids, id, secOf) {
  if (ids.length && ids.some((x) => secOf(x) !== secOf(id))) return null;
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

export function range(order, anchor, id) {
  const a = order.indexOf(anchor);
  const b = order.indexOf(id);
  if (b < 0) return [];
  if (a < 0) return [id];
  return order.slice(Math.min(a, b), Math.max(a, b) + 1);
}

export function hits(rects, box) {
  const x2 = box.x + box.w;
  const y2 = box.y + box.h;
  return Object.entries(rects)
    .filter(([, r]) => r.x <= x2 && r.x + r.w >= box.x && r.y <= y2 && r.y + r.h >= box.y)
    .map(([id]) => id);
}

export function clampDelta(areas, dc, dr, cols) {
  const list = Object.values(areas);
  if (!list.length) return { dc: 0, dr: 0 };
  const left = Math.min(...list.map((a) => a.col));
  const right = Math.max(...list.map((a) => a.col + a.span - 1));
  const top = Math.min(...list.map((a) => a.row));
  return {
    dc: Math.min(Math.max(dc, 1 - left), cols - right),
    dr: Math.max(dr, 1 - top),
  };
}

export const nudgeStep = (shift) => (shift ? NUDGE_BIG : NUDGE);

export const popupStays = (n) => n === 1;

export const offscreen = (r, vh) => r.top < 0 || r.bottom > vh;
