import { COLS } from './layout/grid.js';
import { MAX_HEADER_ROWS } from './header-rows.js';
import { isObject } from './is.js';

export const MENU_KEY = 'menu';
export const MENU_AREA_KEYS = ['col', 'span', 'row', 'rows'];
export const MENU_DEFAULT = Object.freeze({ col: 1, span: COLS, row: 1 });

const whole = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
const MAX = { col: COLS, span: COLS, row: MAX_HEADER_ROWS, rows: MAX_HEADER_ROWS };

export function menuOf(header) {
  const m = header?.[MENU_KEY];
  if (!isObject(m)) return null;
  const out = {};
  for (const k of MENU_AREA_KEYS) if (whole(m[k], MAX[k])) out[k] = m[k];
  if (out.span !== undefined) out.span = Math.min(out.span, COLS - (out.col ?? 1) + 1);
  return Object.keys(out).length ? out : null;
}

export function menuStored(area, bottom = 0) {
  const col = Math.min(Math.max(1, area.col), COLS);
  const span = Math.min(Math.max(1, area.span), COLS - col + 1);
  const row = Math.max(1, area.row);
  const out = {};
  if (col !== MENU_DEFAULT.col) out.col = col;
  if (span !== MENU_DEFAULT.span) out.span = span;
  if (row !== MENU_DEFAULT.row) out.row = row;
  if (!(bottom > 0 && row + area.rows - 1 >= bottom)) out.rows = Math.max(1, area.rows);
  return Object.keys(out).length ? out : undefined;
}

export const menuStyle = (menu) => {
  if (!menu) return '';
  const vars = [
    menu.col !== undefined && `--c:${menu.col}`,
    menu.span !== undefined && `--s:${menu.span}`,
    menu.row !== undefined && `--r:${menu.row}`,
    menu.rows !== undefined && `--re:${(menu.row ?? 1) + menu.rows}`,
  ].filter(Boolean);
  return vars.join(';');
};

export function checkMenu(d) {
  const m = d?.[MENU_KEY];
  if (m === undefined) return [];
  if (!isObject(m)) return [`"menu" must be an object { col, span, row, rows } (the menu's area)`];
  const out = Object.keys(m)
    .filter((k) => !MENU_AREA_KEYS.includes(k))
    .map((k) => `menu: unknown key "${k}" (col, span, row, rows)`);
  for (const k of MENU_AREA_KEYS)
    if (m[k] !== undefined && !whole(m[k], MAX[k]))
      out.push(`menu.${k} must be a whole number from 1 to ${MAX[k]}`);
  const col = whole(m.col, COLS) ? m.col : 1;
  if (whole(m.span, COLS) && col + m.span - 1 > COLS)
    out.push(`menu: col ${col} and span ${m.span} reach past column ${COLS}`);
  return out;
}
