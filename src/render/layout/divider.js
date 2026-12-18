import { isObject } from '../is.js';
import { unknownKeyProblems } from '../unknown-keys.js';

export const DIVIDER_SHAPES = ['wave', 'curve', 'slant', 'scallop', 'jagged', 'pointed', 'rounded'];
export const DIVIDER_DEFAULTS = { height: 3, repeats: 6 };
const KEYS = ['shape', 'height', 'repeats'];
const PERIOD = 100;

const whole = (v) => Number.isInteger(v) && v >= 1;
const n = (v) => Math.round(v * 100) / 100;

export function dividerOf(s) {
  const d = s?.divider;
  if (!isObject(d) || !DIVIDER_SHAPES.includes(d.shape)) return null;
  return {
    shape: d.shape,
    height: whole(d.height) ? d.height : DIVIDER_DEFAULTS.height,
    repeats: whole(d.repeats) ? d.repeats : DIVIDER_DEFAULTS.repeats,
  };
}

export const phoneRepeatsOf = (repeats) => Math.max(1, Math.round(repeats / 2));

export function dividerProblems(d) {
  if (d === undefined) return [];
  const shape = `"divider" must be an object { ${KEYS.join(', ')} }`;
  if (!isObject(d)) return [shape];
  const out = [];
  const bad = (key, want) => out.push(`"divider.${key}" must be ${want}`);
  out.push(...unknownKeyProblems(d, KEYS, 'divider key'));
  if (d.shape === undefined) bad('shape', DIVIDER_SHAPES.join(', '));
  else if (!DIVIDER_SHAPES.includes(d.shape)) bad('shape', `one of ${DIVIDER_SHAPES.join(', ')}`);
  for (const key of ['height', 'repeats'])
    if (d[key] !== undefined && !whole(d[key])) bad(key, 'a whole number from 1, or left out');
  return out;
}

function edgeOf(shape, x0) {
  const at = (x, y) => `${n(x0 + x)} ${n(y)}`;
  switch (shape) {
    case 'wave': {
      const pts = [];
      for (let x = 0; x <= PERIOD; x += 5)
        pts.push(at(x, 50 - 50 * Math.cos((2 * Math.PI * x) / PERIOD)));
      return `L${pts.join(' L')}`;
    }
    case 'curve':
      return `Q${at(PERIOD / 2, 200)} ${at(PERIOD, 0)}`;
    case 'slant':
      return `L${at(PERIOD, 100)}`;
    case 'scallop':
      return `A50 50 0 0 0 ${at(PERIOD, 0)}`;
    case 'jagged':
      return `L${at(PERIOD / 4, 100)} L${at(PERIOD / 2, 0)} L${at((3 * PERIOD) / 4, 100)} L${at(PERIOD, 0)}`;
    case 'pointed':
      return `L${at(PERIOD / 2, 100)} L${at(PERIOD, 0)}`;
    case 'rounded':
      return `L${at(0, 50)} A50 50 0 0 0 ${at(PERIOD, 50)} L${at(PERIOD, 0)}`;
    default:
      return '';
  }
}

export function dividerMask(shape, repeats) {
  const width = PERIOD * repeats;
  let edge = 'M0 0';
  for (let k = 0; k < repeats; k++) edge += edgeOf(shape, k * PERIOD);
  const path = `${edge} L${width} 100 L0 100 Z`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${width} 100' preserveAspectRatio='none'><path d='${path}' fill='%23000'/></svg>`;
  return `url(data:image/svg+xml,${svg
    .replace(/#/g, '%23')
    .replace(/</g, '%3C')
    .replace(/>/g, '%3E')
    .replace(/ /g, '%20')
    .replace(/'/g, '%27')})`;
}

export function underDividerOf(above) {
  const d = dividerOf(above);
  if (!d) return null;
  return {
    height: d.height,
    mask: dividerMask(d.shape, d.repeats),
    phoneMask: dividerMask(d.shape, phoneRepeatsOf(d.repeats)),
  };
}

export const underDividerClass = (under) => (under ? ' sec--under-divider' : '');

export const underDividerVars = (under) =>
  under
    ? `;--divider-h:${under.height};--divider-mask:${under.mask};--divider-mask-phone:${under.phoneMask}`
    : '';

const shown = (s) => s?.enabled !== false && !s?.missing;

export function underDividers(sections, first = null) {
  const list = Array.isArray(sections) ? sections : [];
  let above = first;
  return list.map((s) => {
    if (!shown(s)) return null;
    const under = underDividerOf(above);
    above = s;
    return under;
  });
}

export function lastShownSection(sections) {
  const list = Array.isArray(sections) ? sections : [];
  return list.filter(shown).at(-1) ?? null;
}
