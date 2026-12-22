import { COLS } from '../layout/grid.js';
import { MAX_HEADER_ROWS } from './header-rows.js';
import { isObject } from '../is.js';

export const MENU_KEY = 'menuArea';
export const MENU_AREA_KEYS = ['col', 'span', 'row', 'rows'];
export const MENU_DEFAULT = Object.freeze({ col: 1, span: COLS, row: 1 });
export const HEADER_AREAS = Object.freeze({
  logo: 'logoArea',
  menu: 'menuArea',
  cta: 'ctaArea',
  social: 'socialArea',
});
export const HEADER_AREA_KEYS = Object.values(HEADER_AREAS);
export const MENU_ALIGNS = ['start', 'center', 'end'];
const MENU_ALIGN_FLEX = { start: 'flex-start', end: 'flex-end' };
const withAlign = (out, align) => {
  if (MENU_ALIGN_FLEX[align]) out.align = align;
  return out;
};

export const CTA_STYLES = ['primary', 'secondary', 'tertiary'];

const whole = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
const MAX = { col: COLS, span: COLS, row: MAX_HEADER_ROWS, rows: MAX_HEADER_ROWS };

export function areaOf(header, key = MENU_KEY) {
  const m = header?.[key];
  if (!isObject(m)) return null;
  const out = {};
  for (const k of MENU_AREA_KEYS) if (whole(m[k], MAX[k])) out[k] = m[k];
  if (out.span !== undefined) out.span = Math.min(out.span, COLS - (out.col ?? 1) + 1);
  if (key === MENU_KEY) withAlign(out, m.align);
  return Object.keys(out).length ? out : null;
}

export const menuOf = (header) => areaOf(header, MENU_KEY);

export function areaStored(area, bottom = 0) {
  const col = Math.min(Math.max(1, area.col), COLS);
  const span = Math.min(Math.max(1, area.span), COLS - col + 1);
  const row = Math.max(1, area.row);
  const out = {};
  if (col !== MENU_DEFAULT.col) out.col = col;
  if (span !== MENU_DEFAULT.span) out.span = span;
  if (row !== MENU_DEFAULT.row) out.row = row;
  if (!(bottom > 0 && row + area.rows - 1 >= bottom)) out.rows = Math.max(1, area.rows);
  withAlign(out, area.align);
  return Object.keys(out).length ? out : undefined;
}

export const menuStored = areaStored;

export const areaStyle = (area) => {
  if (!area) return '';
  const vars = [
    area.col !== undefined && `--c:${area.col}`,
    area.span !== undefined && `--s:${area.span}`,
    area.row !== undefined && `--r:${area.row}`,
    area.rows !== undefined && `--re:${(area.row ?? 1) + area.rows}`,
    MENU_ALIGN_FLEX[area.align] && `--menu-align:${MENU_ALIGN_FLEX[area.align]}`,
  ].filter(Boolean);
  return vars.join(';');
};

export const menuStyle = areaStyle;

export function checkArea(d, key = MENU_KEY) {
  const m = d?.[key];
  if (m === undefined) return [];
  if (!isObject(m)) return [`"${key}" must be an object { col, span, row, rows } (an area on the header grid)`];
  const allowed = key === MENU_KEY ? [...MENU_AREA_KEYS, 'align'] : MENU_AREA_KEYS;
  const out = Object.keys(m)
    .filter((k) => !allowed.includes(k))
    .map((k) => `${key}: unknown key "${k}" (${allowed.join(', ')})`);
  if (key === MENU_KEY && m.align !== undefined && !MENU_ALIGNS.includes(m.align))
    out.push(`${key}.align must be one of ${MENU_ALIGNS.join(', ')}`);
  for (const k of MENU_AREA_KEYS)
    if (m[k] !== undefined && !whole(m[k], MAX[k]))
      out.push(`${key}.${k} must be a whole number from 1 to ${MAX[k]}`);
  const col = whole(m.col, COLS) ? m.col : 1;
  if (whole(m.span, COLS) && col + m.span - 1 > COLS)
    out.push(`${key}: col ${col} and span ${m.span} reach past column ${COLS}`);
  return out;
}

export const checkMenu = (d) => checkArea(d, MENU_KEY);

export const ctaStyleOf = (header) =>
  CTA_STYLES.includes(header?.cta?.style) ? header.cta.style : 'primary';
