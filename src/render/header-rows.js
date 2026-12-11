/**
 * The header's height as a number of grid rows (content/header.json, the Header's Style tab):
 *
 *   "rows": 7,        the header's height on desktop, in rows of the grid
 *   "rowsPhone": 11   on phones (below 760px)
 *
 * The header's height always follows the grid: left out, "rows" is DEFAULT_HEADER_ROWS (8) and
 * "rowsPhone" DEFAULT_HEADER_ROWS_PHONE (11). A row is a contained section's cell (--grid-row,
 * src/client/styles/_tokens.scss), so the header grows with the window as the sections' rows do.
 * Site-wide, no per-page value. They set --header-h (the header's height, the first section's
 * top padding: modules/navbar.js) in <style id="header-rows"> in the head (shell/layout.js),
 * :root:root so they beat a theme's tokens.scss.
 */
export const MAX_HEADER_ROWS = 30;
/** The header's height in grid rows when header.json sets none: desktop, phone. */
export const DEFAULT_HEADER_ROWS = 8;
export const DEFAULT_HEADER_ROWS_PHONE = 11;
export const HEADER_ROW_KEYS = ['rows', 'rowsPhone'];
/** The phone breakpoint ($bp-sm in src/client/styles/_tokens.scss: a media query takes no var). */
const PHONE = '(width <= 760px)';

/** A stored row count, or null when it isn't a whole number from 1 to MAX_HEADER_ROWS. */
export const headerRows = (v) => (Number.isInteger(v) && v >= 1 && v <= MAX_HEADER_ROWS ? v : null);

/** header.json's rows: { rows, rowsPhone }; a missing one is its default (8, 11). */
export function headerRowsOf(header) {
  return {
    rows: headerRows(header?.rows) ?? DEFAULT_HEADER_ROWS,
    rowsPhone: headerRows(header?.rowsPhone) ?? DEFAULT_HEADER_ROWS_PHONE,
  };
}

const height = (n) => `:root:root { --header-h: calc(${n} * var(--grid-row)); }`;

/** The header-rows style's CSS: --header-h on desktop, and on phones when it differs. */
export function headerRowsCss(header) {
  const { rows, rowsPhone } = headerRowsOf(header);
  return [height(rows), rowsPhone !== rows ? `@media ${PHONE} { ${height(rowsPhone)} }` : '']
    .filter(Boolean)
    .join(' ');
}

/** Problems of header.json's rows (validate.js, ewcms check). */
export function checkHeaderRows(d) {
  return HEADER_ROW_KEYS.filter((k) => d?.[k] !== undefined && headerRows(d[k]) === null).map(
    (k) =>
      `"${k}" must be a whole number of grid rows from 1 to ${MAX_HEADER_ROWS} (the header's height)`,
  );
}
