const COLS = 120;
const MCOLS = 60;
const CONTAINED = 115;

export function padOf(vw) {
  return Math.min(40, Math.max(16, vw * 0.026));
}

export function cellSize({
  viewport,
  fullWidth = false,
  containedCols = CONTAINED,
  maxWidth,
} = {}) {
  const vw = Number(viewport) || 0;
  const phone = vw <= 500;
  const columns = phone ? MCOLS : COLS;
  if (!(vw > 0) || !(columns > 0)) return 0;
  let cell;
  if (fullWidth) cell = vw / columns;
  else {
    const pad = padOf(vw);
    if (phone) cell = (vw - 2 * pad) / columns;
    else {
      const cols = Number.isInteger(containedCols) ? containedCols : CONTAINED;
      let cpad = Math.max(pad, ((COLS - cols) * vw) / 240);
      if (Number.isFinite(maxWidth) && maxWidth > 0) cpad = Math.max(cpad, (vw - maxWidth) / 2);
      cell = (vw - 2 * cpad) / columns;
    }
  }
  return Math.max(1 / 64, Math.floor(cell * 64) / 64);
}

export function columnsOf(viewport) {
  return (Number(viewport) || 0) <= 500 ? MCOLS : COLS;
}

export function rowOf(blockTop, sectionTop, paddingTop, cell) {
  if (!(cell > 0)) return 1;
  return Math.max(1, 1 + Math.round((blockTop - sectionTop - paddingTop) / cell));
}

export function colOf(blockLeft, sectionContentLeft, cell) {
  if (!(cell > 0)) return 1;
  return Math.max(1, 1 + Math.round((blockLeft - sectionContentLeft) / cell));
}

export function spanOf(width, cell, columns, col = 1) {
  if (!(cell > 0)) return 1;
  let span = Math.max(1, Math.round(width / cell));
  const start = Math.min(Math.max(1, col), columns);
  if (start + span - 1 > columns) span = Math.max(1, columns - start + 1);
  return span;
}

export function keepInside(col, span, columns) {
  let nextCol = Math.min(Math.max(1, col), columns);
  let nextSpan = Math.max(1, span);
  if (nextCol + nextSpan - 1 > columns) nextSpan = Math.max(1, columns - nextCol + 1);
  return { col: nextCol, span: nextSpan };
}
