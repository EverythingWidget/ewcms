const UP_DOWN =
  '<svg viewBox="0 0 320 512" aria-hidden="true"><path d="M182.6 9.4c-12.5-12.5-32.8-12.5-45.3 0l-96 96c-9.2 9.2-11.9 22.9-6.9 34.9S51.1 160 64 160h64v192H64c-12.9 0-24.6 7.8-29.6 19.8s-2.2 25.7 6.9 34.9l96 96c12.5 12.5 32.8 12.5 45.3 0l96-96c9.2-9.2 11.9-22.9 6.9-34.9S268.9 352 256 352h-64V160h64c12.9 0 24.6-7.8 29.6-19.8s2.2-25.7-6.9-34.9l-96-96z"/></svg>';

export function tagParts(p, from = null, auto = false) {
  const size = `${p.span}×${auto ? 'auto' : p.rows}`;
  const pos = `${p.row}×${p.col}`;
  return {
    size,
    pos,
    sizeCh: !!from && (from.span !== p.span || (!auto && from.rows !== p.rows)),
    posCh: !!from && (from.row !== p.row || from.col !== p.col),
  };
}

export function tagHtml(p, from = null, auto = false, toggle = true, name = '') {
  const t = tagParts(p, from, auto);
  const part = (v, ch) => (ch ? `<b class="ch">${v}</b>` : v);
  const title = auto
    ? 'Auto height: as tall as its content (click: fixed rows)'
    : 'Auto height: off (click: as tall as its content)';
  const button = toggle
    ? `<i class="auto${auto ? ' is-on' : ''}" data-auto title="${title}">${UP_DOWN}</i>`
    : '';
  return `${name ? `${name} · ` : ''}${button}${part(t.size, t.sizeCh)} · ${part(t.pos, t.posCh)}`;
}

export function shownPlace(el, win) {
  const cs = win.getComputedStyle(el);
  const n = (v) => parseInt(v, 10);
  const tracks = (v) => (v && v !== 'none' ? v.split(' ').length : 0);
  const spanOf = (start, end, count = 0) => {
    const m = /span\s+(\d+)/.exec(end);
    if (m) return n(m[1]);
    return (n(end) < 0 ? count + 2 + n(end) : n(end)) - n(start);
  };
  const grid = el.parentElement ? win.getComputedStyle(el.parentElement) : null;
  const col = n(cs.gridColumnStart);
  const span = spanOf(cs.gridColumnStart, cs.gridColumnEnd, tracks(grid?.gridTemplateColumns));
  let row = n(el.style.getPropertyValue('--fr')) || n(cs.gridRowStart);
  let rows =
    n(el.style.getPropertyValue('--frs')) ||
    spanOf(cs.gridRowStart, cs.gridRowEnd, tracks(grid?.gridTemplateRows));
  if ((!Number.isInteger(row) || row < 1 || !Number.isInteger(rows) || rows < 1) && grid)
    ({ row, rows } = autoPlace(el, grid, row, rows));
  return { col, span, row, rows };
}

function autoPlace(el, grid, row, rows) {
  const sizes = String(grid.gridTemplateRows || '')
    .split(' ')
    .map(parseFloat)
    .filter(Number.isFinite);
  if (!sizes.length || typeof el.getBoundingClientRect !== 'function' || !el.parentElement)
    return { row: row || 1, rows: rows || 1 };
  const box = el.getBoundingClientRect();
  const parent = el.parentElement.getBoundingClientRect();
  const gap = parseFloat(grid.rowGap) || 0;
  const top = box.top - parent.top - (parseFloat(grid.paddingTop) || 0);
  let at = 0;
  let found = 1;
  for (let i = 0; i < sizes.length; i++) {
    if (top < at + sizes[i] + gap / 2 || i === sizes.length - 1) {
      found = i + 1;
      break;
    }
    at += sizes[i] + gap;
  }
  let span = 1;
  let covered = sizes[found - 1] || box.height;
  while (covered + 1 < box.height && found - 1 + span < sizes.length) {
    covered += gap + sizes[found - 1 + span];
    span++;
  }
  return {
    row: Number.isInteger(row) && row > 0 ? row : found,
    rows: Number.isInteger(rows) && rows > 0 ? rows : span,
  };
}
