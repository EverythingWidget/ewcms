/**
 * The Slider field's numbers (Slider.svelte), kept out of the component so they are tested:
 * a value snapped to its step and kept in its range, the share of the track it fills, the value
 * a pointer at x on the track stands for, a key's new value, and a typed text's value.
 */

/** Decimals of a step (0.05: 2, 1: 0). */
export function decimalsOf(step) {
  const s = String(step);
  const e = /e-(\d+)$/i.exec(s);
  if (e) return Number(e[1]);
  return (s.split('.')[1] || '').length;
}

/** `v` on the step grid from `min`, inside min..max (not a number: min). */
export function snap(v, { min = 0, max = 100, step = 1 } = {}) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  const k = Math.round((n - min) / step);
  const out = Math.min(max, Math.max(min, min + k * step));
  return Number(out.toFixed(decimalsOf(step)));
}

/** The share (0..1) of the track up to `v`. */
export function shareOf(v, { min = 0, max = 100 } = {}) {
  if (max <= min) return 0;
  return Math.min(1, Math.max(0, (Number(v) - min) / (max - min)));
}

/**
 * The value at `x` px on a track `width` px wide whose handle (`edge`: half of it) stays inside:
 * x at or before edge is min, at or after width - edge is max.
 */
export function valueAt(x, width, range, edge = 8) {
  const { min = 0, max = 100 } = range;
  const room = width - 2 * edge;
  const t = room > 0 ? Math.min(1, Math.max(0, (x - edge) / room)) : 0;
  return snap(min + t * (max - min), range);
}

/**
 * A key's new value on the track, or null (not a slider key): arrows a step (Shift: ten),
 * Page Up / Down ten steps, Home / End the ends.
 */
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

/** A typed text's value (a comma as the decimal point too), snapped; not a number: null. */
export function typedValue(text, range) {
  const s = String(text ?? '')
    .trim()
    .replace(',', '.')
    .replace(/%$/, '');
  if (s === '' || !Number.isFinite(Number(s))) return null;
  return snap(Number(s), range);
}

/** The value as the number box shows it: the step's decimals. */
export const formatValue = (v, step = 1) => Number(v).toFixed(decimalsOf(step));
