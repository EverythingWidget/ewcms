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
  const row = n(el.style.getPropertyValue('--fr')) || n(cs.gridRowStart);
  const rows = n(el.style.getPropertyValue('--frs')) || spanOf(cs.gridRowStart, cs.gridRowEnd, tracks(grid?.gridTemplateRows));
  return { col, span, row, rows };
}
