/**
 * Where the header's menu sits (content/header.json "menu", moved and resized in the editor's
 * Header like a widget):
 *
 *   "menu": { "col": 21, "span": 60, "row": 2, "rows": 4 }
 *
 * An area of the header's own grid: the contained section's square cells (--grid-row,
 * src/client/styles/_tokens.scss), 120 columns wide, as many rows as the header is tall. The
 * items sit in the middle of it, across and down, with no popup. Every key is optional and a
 * default is left out: col 1, span 120 (the full width), row 1 and rows left out (down to the
 * header's bottom edge), so `menu` itself is left out while the menu fills the header, as it
 * always did (the items centred). Without `menu` the published header is the markup it always
 * was; the editor shows the same grid always, to arrange the menu on. Desktop only: a phone
 * has the Menu button (its large links), not this.
 *
 * The area is the nav's CSS variables (--c, --s, --r and --re, the row after its last), set in
 * its style attribute (the editor sets them as it is dragged: menuStyle) and read by
 * _chrome.scss `.header__grid > .nav`.
 */
import { COLS } from './layout/grid.js';
import { MAX_HEADER_ROWS } from './header-rows.js';
import { isObject } from './is.js';

export const MENU_KEY = 'menu';
export const MENU_AREA_KEYS = ['col', 'span', 'row', 'rows'];
/** What a menu key left out means (rows: down to the header's bottom edge). */
export const MENU_DEFAULT = Object.freeze({ col: 1, span: COLS, row: 1 });

const whole = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
const MAX = { col: COLS, span: COLS, row: MAX_HEADER_ROWS, rows: MAX_HEADER_ROWS };

/**
 * header.json's `menu` as stored, its valid keys only (`rows` null: down to the bottom edge),
 * the span kept inside the grid; null when it sets none (the menu fills the header).
 */
export function menuOf(header) {
  const m = header?.[MENU_KEY];
  if (!isObject(m)) return null;
  const out = {};
  for (const k of MENU_AREA_KEYS) if (whole(m[k], MAX[k])) out[k] = m[k];
  if (out.span !== undefined) out.span = Math.min(out.span, COLS - (out.col ?? 1) + 1);
  return Object.keys(out).length ? out : null;
}

/**
 * An area { col, span, row, rows } as header.json stores it: the defaults left out, `rows` too
 * when the area reaches the header's last row (`bottom`, its rows; 0: not known, kept); undefined
 * when nothing is left (the menu fills the header: `menu` is removed).
 */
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

/** The nav's style attribute value for a stored area ('' for none): `--c:3;--s:60;--r:2;--re:6`. */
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

/** Problems of header.json's menu (validate.js, ewcms check). */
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
