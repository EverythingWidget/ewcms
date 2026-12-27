const clone = (v) => structuredClone(v);

export const LOOKS = ['lines', 'grid', 'stripes'];

export const lookOf = (look) => (LOOKS.includes(look) ? look : 'lines');

const emptyCell = () => [];

const emptyRow = (cols) => Array.from({ length: Math.max(1, cols) }, emptyCell);

export function tableSize(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const cols = list.reduce((n, row) => Math.max(n, Array.isArray(row) ? row.length : 0), 0);
  return { rows: list.length, cols };
}

export function starterRows() {
  return [
    [[{ t: 'Column 1' }], [{ t: 'Column 2' }]],
    [[{ t: '' }], [{ t: '' }]],
    [[{ t: '' }], [{ t: '' }]],
  ];
}

export function addRow(rows, at = null) {
  const next = clone(Array.isArray(rows) ? rows : []);
  const cols = Math.max(1, tableSize(next).cols);
  const i = at == null ? next.length : Math.max(0, Math.min(next.length, at));
  next.splice(i, 0, emptyRow(cols));
  return next;
}

export function addCol(rows, at = null) {
  const next = clone(Array.isArray(rows) && rows.length ? rows : [emptyRow(1)]);
  const cols = tableSize(next).cols;
  const i = at == null ? cols : Math.max(0, Math.min(cols, at));
  for (const row of next) {
    if (!Array.isArray(row)) continue;
    while (row.length < cols) row.push(emptyCell());
    row.splice(i, 0, emptyCell());
  }
  return next;
}

export function removeRow(rows, at) {
  const next = clone(Array.isArray(rows) ? rows : []);
  if (next.length <= 1 || at < 0 || at >= next.length) return next;
  next.splice(at, 1);
  return next;
}

export function removeCol(rows, at) {
  const next = clone(Array.isArray(rows) ? rows : []);
  const cols = tableSize(next).cols;
  if (cols <= 1 || at < 0 || at >= cols) return next;
  for (const row of next) if (Array.isArray(row) && row.length > at) row.splice(at, 1);
  return next;
}

export function moveRow(rows, from, to) {
  const next = clone(Array.isArray(rows) ? rows : []);
  if (from === to || from < 0 || to < 0 || from >= next.length || to >= next.length) return next;
  const [row] = next.splice(from, 1);
  next.splice(to, 0, row);
  return next;
}

export function moveCol(rows, from, to) {
  const next = clone(Array.isArray(rows) ? rows : []);
  const cols = tableSize(next).cols;
  if (from === to || from < 0 || to < 0 || from >= cols || to >= cols) return next;
  for (const row of next) {
    if (!Array.isArray(row)) continue;
    while (row.length < cols) row.push(emptyCell());
    const [cell] = row.splice(from, 1);
    row.splice(to, 0, cell);
  }
  return next;
}

export function cellText(cell) {
  return (Array.isArray(cell) ? cell : [])
    .map((r) => (typeof r?.t === 'string' ? r.t : ''))
    .join('')
    .trim();
}

export const cellBody = (runs) => [{ style: 'paragraph', text: Array.isArray(runs) ? runs : [] }];

export const bodyCell = (body) =>
  (Array.isArray(body) ? body : []).flatMap((line, i) => [
    ...(i ? [{ t: ' ' }] : []),
    ...(Array.isArray(line?.text) ? line.text : []),
  ]);

