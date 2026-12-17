export const MAX_HEADER_ROWS = 30;
export const DEFAULT_HEADER_ROWS = 8;
export const DEFAULT_HEADER_ROWS_PHONE = 11;
export const HEADER_ROW_KEYS = ['rows', 'rowsPhone'];
const PHONE = '(width <= 760px)';

export const headerRows = (v) => (Number.isInteger(v) && v >= 1 && v <= MAX_HEADER_ROWS ? v : null);

export function headerRowsOf(header) {
  return {
    rows: headerRows(header?.rows) ?? DEFAULT_HEADER_ROWS,
    rowsPhone: headerRows(header?.rowsPhone) ?? DEFAULT_HEADER_ROWS_PHONE,
  };
}

const height = (n) => `:root:root { --header-h: calc(${n} * var(--grid-row)); }`;

export function headerRowsCss(header) {
  const { rows, rowsPhone } = headerRowsOf(header);
  return [height(rows), rowsPhone !== rows ? `@media ${PHONE} { ${height(rowsPhone)} }` : '']
    .filter(Boolean)
    .join(' ');
}

export function checkHeaderRows(d) {
  return HEADER_ROW_KEYS.filter((k) => d?.[k] !== undefined && headerRows(d[k]) === null).map(
    (k) =>
      `"${k}" must be a whole number of grid rows from 1 to ${MAX_HEADER_ROWS} (the header's height)`,
  );
}
