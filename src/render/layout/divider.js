import { isObject } from '../is.js';
import { unknownKeyProblems } from '../check/unknown-keys.js';

export const DIVIDER_SHAPES = [
  'wave',
  'curve',
  'slant',
  'scallop',
  'jagged',
  'pointed',
  'rounded',
  'corners',
];
export const DIVIDER_DEFAULTS = { height: 3, repeats: 6 };
const KEYS = ['shape', 'height', 'repeats'];
const PERIOD = 100;
const WAVE_HANDLE = 18.21;

const whole = (v) => Number.isInteger(v) && v >= 1;
const n = (v) => Math.round(v * 100) / 100;

export function dividerOf(s) {
  const d = s?.divider;
  if (!isObject(d) || !DIVIDER_SHAPES.includes(d.shape)) return null;
  const heightPhone = s?.phone?.divider?.height;
  return {
    shape: d.shape,
    height: whole(d.height) ? d.height : DIVIDER_DEFAULTS.height,
    repeats: whole(d.repeats) ? d.repeats : DIVIDER_DEFAULTS.repeats,
    ...(whole(heightPhone) ? { heightPhone } : {}),
  };
}

export function dividerHeightPhoneOf(section) {
  const d = dividerOf(section);
  if (!d) return DIVIDER_DEFAULTS.height;
  return d.heightPhone ?? d.height;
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

export function phoneDividerProblems(s) {
  const d = s?.phone?.divider;
  if (d === undefined) return [];
  if (!isObject(d)) return ['"phone.divider" must be an object { height }'];
  const out = unknownKeyProblems(d, ['height'], 'phone.divider key');
  if (d.height !== undefined && !whole(d.height))
    out.push('"phone.divider.height" must be a whole number from 1');
  if (!dividerOf(s)) out.push('"phone.divider" requires a divider');
  return out;
}

function edgeOf(shape, x0) {
  const at = (x, y) => `${n(x0 + x)} ${n(y)}`;
  switch (shape) {
    case 'wave':
      return (
        `C${at(WAVE_HANDLE, 0)} ${at(PERIOD / 2 - WAVE_HANDLE, 100)} ${at(PERIOD / 2, 100)}` +
        ` C${at(PERIOD / 2 + WAVE_HANDLE, 100)} ${at(PERIOD - WAVE_HANDLE, 0)} ${at(PERIOD, 0)}`
      );
    case 'curve':
      return `Q${at(PERIOD / 2, 200)} ${at(PERIOD, 0)}`;
    case 'slant':
      return `L${at(0, 0)} L${at(PERIOD, 100)}`;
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

export function dividerPath(shape, repeats) {
  const width = PERIOD * repeats;
  let edge = 'M0 0';
  for (let k = 0; k < repeats; k++) edge += edgeOf(shape, k * PERIOD);
  return { d: `${edge} L${width} 0 L0 0 Z`, width };
}

function dividerMask(shape, repeats) {
  const { d, width } = dividerPath(shape, repeats);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${width} 100' preserveAspectRatio='none'><path d='${d}' fill='%23000'/></svg>`;
  return `url(data:image/svg+xml,${svg
    .replace(/#/g, '%23')
    .replace(/</g, '%3C')
    .replace(/>/g, '%3E')
    .replace(/ /g, '%20')
    .replace(/'/g, '%27')})`;
}

const masksOf = (d) => ({
  height: d.height,
  mask: dividerMask(d.shape, d.repeats),
  phoneMask: dividerMask(d.shape, phoneRepeatsOf(d.repeats)),
});

export const dividerClass = (own, under) =>
  (own ? ' sec--divider' + (own.shape === 'corners' ? ' sec--divider-corners' : '') : '') +
  (under ? ' sec--under-divider' : '');

export function dividerVars(own, under, layer = null) {
  let out = '';
  if (own) {
    out += `;--divider-h:${own.height}`;
    if (own.heightPhone) out += `;--divider-h-phone:${own.heightPhone}`;
    if (own.shape !== 'corners') {
      const m = masksOf(own);
      out += `;--divider-mask:${m.mask};--divider-mask-phone:${m.phoneMask}`;
    }
  }
  if (under) {
    out += `;--under-divider-h:${under.height}`;
    if (under.heightPhone) out += `;--under-divider-h-phone:${under.heightPhone}`;
  }
  if (layer !== null && (own || under)) out += `;--divider-z:${layer}`;
  return out;
}

const shown = (s) => s?.enabled !== false && !s?.missing;

export function dividersOf(sections, above = null) {
  const list = Array.isArray(sections) ? sections : [];
  const visible = list.filter(shown);
  const count = visible.length + (above ? 1 : 0);
  let previous = above;
  let order = above ? 1 : 0;
  return list.map((s) => {
    if (!shown(s)) return { own: null, under: null, layer: null };
    const own = dividerOf(s);
    const under = dividerOf(previous);
    previous = s;
    const layer = count - order;
    order++;
    return { own, under, layer };
  });
}

export function lastShownSection(sections) {
  const list = Array.isArray(sections) ? sections : [];
  return list.filter(shown).at(-1) ?? null;
}

export const followsDivider = (above, sections) =>
  !!dividerOf(above) && (Array.isArray(sections) ? sections : []).some(shown);
