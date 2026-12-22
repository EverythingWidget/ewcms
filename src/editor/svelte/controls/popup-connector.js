export const STUB = 2;
export const RING = 2;
export const LEVEL_EPS = 0.5;
export const HANDLE_MIN = 32;
export const HANDLE_MAX = 140;
export const SAME_SIDE_EXTRA = 48;

export function mid(r, side) {
  return { x: side === 'left' ? r.left : r.right, y: r.top + r.height / 2 };
}

export function inside(p, r) {
  return p.x > r.left + 1 && p.x < r.right - 1 && p.y > r.top && p.y < r.bottom;
}

function out(side) {
  return side === 'left' ? -1 : 1;
}

export function connect(source, head, pop, bounds) {
  if (!source || !head || !pop || !bounds) return null;
  const pairs = [
    ['left', 'left'],
    ['left', 'right'],
  ];
  let best = null;
  for (const [rs, hs] of pairs) {
    const a = mid(source, rs);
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
    const hidden = inside(a, pop) || inside(b, source) ? 1e4 : 0;
    const score = Math.abs(dx) + Math.abs(dy) * 0.1 + penalty + hidden;
    if (!best || score < best.score) best = { rs, hs, a, b, score };
  }
  return best;
}

export function handleLength(p1x, p2x, sameSide) {
  const span = Math.abs(p1x - p2x) / 2 + (sameSide ? SAME_SIDE_EXTRA : 0);
  return Math.min(HANDLE_MAX, Math.max(HANDLE_MIN, span));
}

export function isStraight(p1x, p1y, p2x, p2y) {
  return Math.abs(p2y - p1y) < LEVEL_EPS;
}

export function rectsOverlap(a, b) {
  if (!a || !b) return false;
  return a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
}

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

export function connectorPath(source, head, pop, bounds, opts) {
  const pair = connect(source, head, pop, bounds);
  return pair ? pathFromPair(pair, opts) : null;
}
