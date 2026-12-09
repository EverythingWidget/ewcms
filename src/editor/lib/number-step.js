const num = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string' || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export const shownNumber = (value, placeholder) => num(value) ?? num(placeholder);

const decimals = (n) => {
  const s = String(n);
  const e = s.match(/e-(\d+)$/);
  if (e) return +e[1];
  const dot = s.indexOf('.');
  return dot < 0 ? 0 : s.length - dot - 1;
};

export function stepNumber({ value, placeholder, min, max, step, dir }) {
  const by = num(step) > 0 ? num(step) : 1;
  const lo = num(min);
  const hi = num(max);
  const from = shownNumber(value, placeholder);
  let next = from === null ? (lo ?? 0) + (dir > 0 ? by : 0) : from + dir * by;
  if (from === null && dir < 0) next = lo ?? 0;
  const places = Math.max(decimals(by), from === null ? 0 : decimals(from));
  next = Number(next.toFixed(Math.min(places, 10)));
  if (lo !== null && next < lo) next = lo;
  if (hi !== null && next > hi) next = hi;
  return from !== null && next === from && num(value) !== null ? null : next;
}

export function atLimit({ value, placeholder, min, max, dir }) {
  const n = shownNumber(value, placeholder);
  if (n === null) return false;
  const edge = num(dir < 0 ? min : max);
  return edge !== null && (dir < 0 ? n <= edge : n >= edge);
}
