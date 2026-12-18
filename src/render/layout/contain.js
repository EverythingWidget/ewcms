import { COLS, MCOLS } from './grid.js';
import { isObject } from '../is.js';
import { layoutSpaceVars, spaceRows } from './space.js';

export const CONTAINED = 115;
export const CONTAINED_MIN = 60;
const padAt = (vw) => Math.min(40, Math.max(16, vw * 0.026));

export function containedOf(theme) {
  const n = theme?.layout?.containedCols;
  return Number.isInteger(n) && n >= CONTAINED_MIN && n <= COLS ? n : CONTAINED;
}

export const containedWidth = (vw, n = CONTAINED) => Math.min(vw - 2 * padAt(vw), (vw * n) / COLS);

export const gridRowPx = (vw, n = CONTAINED, phone = false) =>
  phone ? (vw - 2 * padAt(vw)) / MCOLS : containedWidth(vw, n) / COLS;

export const BUTTON_SURFACES = ['glass', 'flat'];
export const GLASS_BACKDROP = 'blur(22px) saturate(180%)';
export const BUTTON_SHAPE_KEYS = [
  ['radius', '--btn-radius'],
  ['paddingX', '--btn-pad-x'],
  ['paddingY', '--btn-pad-y'],
];

const isPx = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

export function layoutVarList(theme) {
  const out = [];
  const n = containedOf(theme);
  if (n !== CONTAINED) out.push(['--contain', String(n)]);
  const layout = isObject(theme?.layout) ? theme.layout : {};
  if (isPx(layout.radius)) out.push(['--radius', `${layout.radius}px`]);
  const buttons = isObject(layout.buttons) ? layout.buttons : {};
  for (const [key, name] of BUTTON_SHAPE_KEYS)
    if (isPx(buttons[key])) out.push([name, `${buttons[key]}px`]);
  if (buttons.surface === 'flat') out.push(['--btn-backdrop', 'none']);
  else if (buttons.surface === 'glass') out.push(['--btn-backdrop', GLASS_BACKDROP]);
  for (const d of layoutSpaceVars(theme)) out.push(d.split(': '));
  return out;
}

export const layoutVars = (theme) =>
  layoutVarList(theme)
    .map(([name, value]) => `${name}: ${value}`)
    .join('; ');

export const LAYOUT_VARS = [
  '--contain',
  '--section-space',
  '--section-space-phone',
  '--radius',
  ...BUTTON_SHAPE_KEYS.map(([, name]) => name),
  '--btn-backdrop',
];

export function checkLayout(l) {
  if (l === undefined) return [];
  if (!l || typeof l !== 'object' || Array.isArray(l))
    return [
      '"layout" must be an object { containedCols, sectionSpace, sectionSpacePhone, radius, buttons }',
    ];
  const out = [];
  const n = l.containedCols;
  if (n !== undefined && !(Number.isInteger(n) && n >= CONTAINED_MIN && n <= COLS))
    out.push(
      `"layout.containedCols" must be a whole number of columns from ${CONTAINED_MIN} to ${COLS}`,
    );
  const rows = (key) => {
    if (l[key] !== undefined && spaceRows(l[key]) === null)
      out.push(`"layout.${key}" must be a whole number of rows from 0 to 999`);
  };
  rows('sectionSpace');
  rows('sectionSpacePhone');
  if (l.radius !== undefined && !isPx(l.radius))
    out.push('"layout.radius" must be a number of px, 0 or more');
  const b = l.buttons;
  if (b !== undefined) {
    if (!isObject(b))
      out.push('"layout.buttons" must be an object { radius, paddingX, paddingY, surface }');
    else {
      const shape = BUTTON_SHAPE_KEYS.map(([key]) => key);
      for (const [key, v] of Object.entries(b)) {
        if (shape.includes(key)) {
          if (!isPx(v)) out.push(`"layout.buttons.${key}" must be a number of px, 0 or more`);
        } else if (key === 'surface') {
          if (!BUTTON_SURFACES.includes(v))
            out.push(`"layout.buttons.surface" must be ${BUTTON_SURFACES.join(' or ')}`);
        } else out.push(`"layout.buttons.${key}" is not a button shape setting`);
      }
    }
  }
  const keys = ['containedCols', 'sectionSpace', 'sectionSpacePhone', 'radius', 'buttons'];
  for (const k of Object.keys(l))
    if (!keys.includes(k)) out.push(`"layout.${k}" is not a layout setting`);
  return out;
}
