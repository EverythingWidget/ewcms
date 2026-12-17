import { COLS, MCOLS, baseOf, halfArea, phoneAreaOf, placeOf } from './grid.js';

export { halfArea, phoneAreaOf };

const int = (v, fallback) => {
  const n = parseInt(v, 10);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

export function parseLink(v) {
  const m = v && /^(\S+)\s+(-?\d+)$/.exec(v);
  return m ? { to: m[1], gap: Number(m[2]) } : null;
}

export const linkOfEl = (el, phone) => parseLink(phone ? el.dataset.mlink : el.dataset.link);

export function areaOfEl(el, phone) {
  const s = el.style;
  const [c, sp, r, rs] = phone ? ['--mc', '--ms', '--mr', '--mrs'] : ['--c', '--s', '--r', '--rs'];
  return {
    col: int(s.getPropertyValue(c), 1),
    span: int(s.getPropertyValue(sp), phone ? MCOLS : COLS),
    row: int(s.getPropertyValue(r), 1),
    rows: int(s.getPropertyValue(rs), 1),
  };
}

export function widthOf(cs) {
  // getComputedStyle width ignores transforms and keeps the fraction.
  let width = parseFloat(cs.width) || 0;
  if (cs.boxSizing === 'border-box')
    width -=
      parseFloat(cs.paddingLeft) +
      parseFloat(cs.paddingRight) +
      parseFloat(cs.borderLeftWidth) +
      parseFloat(cs.borderRightWidth);
  return width;
}

export function flowAreas(sec, phone, widgetOf, els = null, idOf = (el) => el.dataset.widget) {
  const out = {};
  const list =
    els ||
    [...sec.querySelectorAll('[data-widget]')].filter((el) => el.closest('[data-sec]') === sec);
  for (const el of list) {
    const id = idOf(el);
    const widget = widgetOf(id);
    if (!widget) continue;
    const stored = phone ? areaOfEl(el, true) : placeOf(baseOf(widget));
    const row = parseInt(el.style.getPropertyValue('--fr'), 10);
    const rows = parseInt(el.style.getPropertyValue('--frs'), 10);
    out[id] = { ...stored, ...(row > 0 && rows > 0 ? { row, rows } : {}) };
  }
  return out;
}

export function rectOf(el, win) {
  const r = el.getBoundingClientRect();
  return { x: r.left + win.scrollX, y: r.top + win.scrollY, w: r.width, h: r.height };
}

export function boxOf(el, win) {
  const r = el.getBoundingClientRect();
  let l = r.left,
    t = r.top,
    rt = r.right,
    b = r.bottom;
  const clips = (n) => win.getComputedStyle(n).overflow !== 'visible';
  if (!clips(el)) {
    const walk = (n) => {
      for (const k of n.children) {
        const q = k.getBoundingClientRect();
        if (q.width && q.height) {
          l = Math.min(l, q.left);
          t = Math.min(t, q.top);
          rt = Math.max(rt, q.right);
          b = Math.max(b, q.bottom);
        }
        if (!clips(k)) walk(k);
      }
    };
    walk(el);
  }
  return { x: l + win.scrollX, y: t + win.scrollY, w: rt - l, h: b - t };
}

const px = (v) => v.split(' ').map(parseFloat).filter(Number.isFinite);

const share = (v) => (/center/.test(v) ? 0.5 : /end/.test(v) ? 1 : 0);

export function tracksOf(cs, r) {
  const cols = px(cs.gridTemplateColumns);
  const rows = px(cs.gridTemplateRows);
  const sum = (l) => l.reduce((a, b) => a + b, 0);
  const pl = parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
  const pr = parseFloat(cs.paddingRight) + parseFloat(cs.borderRightWidth);
  const pt = parseFloat(cs.paddingTop) + parseFloat(cs.borderTopWidth);
  const pb = parseFloat(cs.paddingBottom) + parseFloat(cs.borderBottomWidth);
  const gx = parseFloat(cs.columnGap) || 0;
  const gy = parseFloat(cs.rowGap) || 0;
  const w = sum(cols) + gx * Math.max(0, cols.length - 1);
  const h = sum(rows) + gy * Math.max(0, rows.length - 1);
  return {
    x: pl + Math.max(0, r.w - pl - pr - w) * share(cs.justifyContent),
    y: pt + Math.max(0, r.h - pt - pb - h) * share(cs.alignContent),
    w,
    h,
    cols,
    rows,
  };
}

export function edgesOf(start, sizes, gap) {
  const starts = [];
  const ends = [];
  let at = start;
  for (const size of sizes) {
    starts.push(at);
    ends.push(at + size);
    at += size + gap;
  }
  return { starts, ends };
}

export function linesOf(sec, win) {
  const cs = win.getComputedStyle(sec);
  const r = rectOf(sec, win);
  const gap = parseFloat(cs.columnGap) || 0;
  const rowGap = parseFloat(cs.rowGap) || 0;
  const row = parseFloat(cs.getPropertyValue('--cell')) || 8;
  const t = tracksOf(cs, r);
  const cols = edgesOf(r.x + t.x, t.cols, gap);
  const rows = edgesOf(r.y + t.y, t.rows, rowGap);
  return { cols, rows, row, rowGap };
}

export function nearest(list, v, step) {
  let best = 0;
  list.forEach((p, i) => {
    if (Math.abs(p - v) < Math.abs(list[best] - v)) best = i;
  });
  const last = list.at(-1);
  if (step && v > last + step / 2) return list.length + Math.round((v - last) / step);
  return best + 1;
}
