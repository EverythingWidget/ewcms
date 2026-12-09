export function decimalsOf(step) {
  const s = String(step);
  const e = /e-(\d+)$/i.exec(s);
  if (e) return Number(e[1]);
  return (s.split('.')[1] || '').length;
}

export function snap(v, { min = 0, max = 100, step = 1 } = {}) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  const k = Math.round((n - min) / step);
  const out = Math.min(max, Math.max(min, min + k * step));
  return Number(out.toFixed(decimalsOf(step)));
}

export function shareOf(v, { min = 0, max = 100 } = {}) {
  if (max <= min) return 0;
  return Math.min(1, Math.max(0, (Number(v) - min) / (max - min)));
}

export function valueAt(x, width, range, edge = 8) {
  const { min = 0, max = 100 } = range;
  const room = width - 2 * edge;
  const t = room > 0 ? Math.min(1, Math.max(0, (x - edge) / room)) : 0;
  return snap(min + t * (max - min), range);
}

export function keyValue(key, v, range, shift = false) {
  const { min = 0, max = 100, step = 1 } = range;
  const by = (n) => snap(Number(v) + n * step, range);
  switch (key) {
    case 'ArrowRight':
    case 'ArrowUp':
      return by(shift ? 10 : 1);
    case 'ArrowLeft':
    case 'ArrowDown':
      return by(shift ? -10 : -1);
    case 'PageUp':
      return by(10);
    case 'PageDown':
      return by(-10);
    case 'Home':
      return min;
    case 'End':
      return max;
    default:
      return null;
  }
}

export function typedValue(text, range) {
  const s = String(text ?? '')
    .trim()
    .replace(',', '.')
    .replace(/%$/, '');
  if (s === '' || !Number.isFinite(Number(s))) return null;
  return snap(Number(s), range);
}

export const formatValue = (v, step = 1) => Number(v).toFixed(decimalsOf(step));
