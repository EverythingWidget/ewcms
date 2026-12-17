import { COLS, MCOLS } from './grid.js';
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

export function layoutVarList(theme) {
  const out = [];
  const n = containedOf(theme);
  if (n !== CONTAINED) out.push(['--contain', String(n)]);
  for (const d of layoutSpaceVars(theme)) out.push(d.split(': '));
  return out;
}

export const layoutVars = (theme) =>
  layoutVarList(theme)
    .map(([name, value]) => `${name}: ${value}`)
    .join('; ');

export const LAYOUT_VARS = ['--contain', '--section-space', '--section-space-phone'];

export function checkLayout(l) {
  if (l === undefined) return [];
  if (!l || typeof l !== 'object' || Array.isArray(l))
    return ['"layout" must be an object { containedCols, sectionSpace, sectionSpacePhone }'];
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
  const keys = ['containedCols', 'sectionSpace', 'sectionSpacePhone'];
  for (const k of Object.keys(l))
    if (!keys.includes(k)) out.push(`"layout.${k}" is not a layout setting`);
  return out;
}
