/**
 * The line from an open widget row or section card to its settings pop-up
 * (PopupConnector.svelte). Side-pair scoring, stubs and the cubic follow the approved
 * mock; the same path for both kinds of card. It is a plain horizontal line only when
 * the two ends share a y (the Bézier would collapse); any other vertical offset is a
 * curve with horizontal tangents.
 *
 * Attach: the middle of the source row's left edge only (a section's title bar or a
 * widget row's head, never the whole card, which is taller when it is expanded, and never
 * the row's right) to the middle of the pop-up header's left or right edge — never top or
 * bottom. The row's ring is inset, so the line starts on the row's edge; the pop-up's
 * ring is outside, so the line ends RING px beyond the header's edge.
 */

export const STUB = 2;
export const RING = 2;
/** |dy| below this (px): the ends share a height; a plain horizontal line, no curve. */
export const LEVEL_EPS = 0.5;
export const HANDLE_MIN = 32;
export const HANDLE_MAX = 140;
export const SAME_SIDE_EXTRA = 48;

export function mid(r, side) {
  return { x: side === 'left' ? r.left : r.right, y: r.top + r.height / 2 };
}

/** True when `p` sits inside `r` (1px inset on the x-axis, so an edge itself is not inside). */
export function inside(p, r) {
  return p.x > r.left + 1 && p.x < r.right - 1 && p.y > r.top && p.y < r.bottom;
}

function out(side) {
  return side === 'left' ? -1 : 1;
}

/**
 * The best pair for a source box `row` (left edge only) and a header box `head`
 * (left or right). `pop` is the whole pop-up (hidden-end tests); `bounds` is the window
 * (same-side bulge). Facing opposite sides (a plain S, or a horizontal line when the
 * ends share a y) win; same-side (a C) is +120, plus +1000 if 0.75 of its handle would
 * leave the window; non-facing opposite sides +400; an end hidden under the other box
 * +1e4. Lowest score wins. The row is never attached on the right.
 */
export function connect(row, head, pop, bounds) {
  if (!row || !head || !pop || !bounds) return null;
  const pairs = [
    ['left', 'left'],
    ['left', 'right'],
  ];
  let best = null;
  for (const [rs, hs] of pairs) {
    const a = mid(row, rs);
    const b = mid(head, hs);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const faces = out(rs) * dx >= 0 && out(hs) * -dx >= 0;
    let penalty = 0;
    if (rs === hs) {
      penalty += 120;
      const k = Math.min(HANDLE_MAX, Math.abs(dx) / 2 + SAME_SIDE_EXTRA);
      const bulge = a.x + out(rs) * k * 0.75;
      if (bulge < bounds.left || bulge > bounds.right) penalty += 1000;
    } else if (!faces) {
      penalty += 400;
    }
    const hidden = inside(a, pop) || inside(b, row) ? 1e4 : 0;
    const score = Math.abs(dx) + Math.abs(dy) * 0.1 + penalty + hidden;
    if (!best || score < best.score) best = { rs, hs, a, b, score };
  }
  return best;
}

export function handleLength(p1x, p2x, sameSide) {
  const span = Math.abs(p1x - p2x) / 2 + (sameSide ? SAME_SIDE_EXTRA : 0);
  return Math.min(HANDLE_MAX, Math.max(HANDLE_MIN, span));
}

/**
 * A plain horizontal line only when the stub ends share a y (|dy| < LEVEL_EPS).
 * Any other vertical offset, however small, is a cubic with horizontal tangents.
 */
export function isStraight(p1x, p1y, p2x, p2y) {
  return Math.abs(p2y - p1y) < LEVEL_EPS;
}

/** True when two axis-aligned boxes overlap (used to hide the line if the source is off-panel). */
export function rectsOverlap(a, b) {
  if (!a || !b) return false;
  return a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
}

/**
 * The SVG path: a 2px stub at each end, then a cubic Bézier with horizontal handles
 * of length `handleLength` — or, when the ends share a y, a plain horizontal line
 * (the cubic would collapse). `ring` is added outward from the header, because the
 * pop-up's ring sits outside the box. Widget and section cards use this same path.
 */
export function pathFromPair({ a, b, rs, hs }, { stub = STUB, ring = RING } = {}) {
  const da = rs === 'left' ? -1 : 1;
  const db = hs === 'left' ? -1 : 1;
  const e = { x: b.x + db * ring, y: b.y };
  const p1 = a.x + da * stub;
  const p2 = e.x + db * stub;
  const straight = isStraight(p1, a.y, p2, e.y);
  let d;
  if (straight) {
    d = `M${a.x} ${a.y} H${e.x}`;
  } else {
    const k = handleLength(p1, p2, rs === hs);
    d = `M${a.x} ${a.y} H${p1} C${p1 + da * k} ${a.y} ${p2 + db * k} ${e.y} ${p2} ${e.y} H${e.x}`;
  }
  return { d, a, e, p1, p2, rs, hs, straight };
}

export function connectorPath(row, head, pop, bounds, opts) {
  const pair = connect(row, head, pop, bounds);
  return pair ? pathFromPair(pair, opts) : null;
}
