import { COLS, MCOLS, ratioOf, sizeOf } from '../../render/layout/index.js';
import { aspectRows, resolveRows } from '../../render/layout/flow.js';
import { linesOf, nearest } from '../../render/layout/geometry.js';
import { selectLink, setAnchor } from '../svelte/state/ui.svelte.js';

const STRAY_ROWS = 2;

export function createOverlayDrag(ctx) {
  const {
    S,
    idOf,
    widgetOf,
    secOf,
    isPhone,
    widgetsIn,
    placesOf,
    linkOfEl,
    boundedRows,
    minOf,
    noSelect,
    onplace,
    onpick,
    escKeys,
  } = ctx;

  function start(e, el, h = '') {
    const id = idOf(el);
    const stored = widgetOf(id);
    if (!stored) return;
    e.preventDefault();
    e.stopPropagation();
    selectLink(null);
    if (S.doc.activeElement?.isContentEditable) S.doc.activeElement.blur();
    noSelect(true);
    const sec = secOf(el);
    const phone = isPhone();
    const saved = new Map([sec, ...widgetsIn(sec)].map((n) => [n, n.style.cssText]));
    const places = placesOf(sec, phone);
    const rows = Number(sec.style.getPropertyValue('--frows')) || 0;
    S.doc.documentElement.setAttribute('data-flow-hold', h ? 'resize' : 'move');
    const from = places[id];
    const items = widgetsIn(sec)
      .filter((n) => places[idOf(n)])
      .map((n) => ({
        id: idOf(n),
        el: n,
        ...places[idOf(n)],
        link: n === el ? null : linkOfEl(n),
      }));
    S.drag = {
      id,
      el,
      sec,
      h,
      from,
      pos: from,
      x: e.clientX,
      y: e.clientY,
      sy: S.win.scrollY,
      maxY: Math.max(0, S.doc.documentElement.scrollHeight - S.win.innerHeight),
      last: null,
      raf: 0,
      phone,
      saved,
      cols: phone ? MCOLS : COLS,
      lines: linesOf(sec, S.win),
      places,
      items,
      link: linkOfEl(el),
      gap: null,
      rows: rows || Number(sec.style.getPropertyValue(phone ? '--mrows' : '--rows')) || 1,
      min: minOf(sec, phone),
      maxRows: boundedRows?.(sec) ? linesOf(sec, S.win).rows.starts.length : 0,
    };
    S.els.sel.classList.add('is-dragging');
    if (!h) S.els.sel.classList.add('is-moving');
    S.win.addEventListener('pointermove', move, true);
    S.win.addEventListener('pointerup', end, true);
    escKeys(cancel, true);
  }

  const EDGE = 48;
  function autoScroll() {
    if (!S.drag || S.drag.raf || !S.drag.last) return;
    const speed = () => {
      const y = S.drag?.last?.clientY ?? EDGE;
      const top = EDGE - y;
      const bottom = y - (S.win.innerHeight - EDGE);
      const v = top > 0 ? -top : bottom > 0 ? bottom : 0;
      const row = (S.drag.lines?.row || 0) + (S.drag.lines?.rowGap || 0) || 16;
      const cap = Math.max(1, Math.round(row));
      return Math.round(Math.max(-cap, Math.min(cap, v / 3)));
    };
    const step = () => {
      if (!S.drag) return;
      S.drag.raf = 0;
      const v = speed();
      if (!v) return;
      const before = S.win.scrollY;
      const to = Math.max(0, Math.min(S.drag.maxY, before + v));
      if (to === before) return;
      S.win.scrollTo(S.win.scrollX, to);
      move(S.drag.last);
      S.drag.raf = S.win.requestAnimationFrame(step);
    };
    S.drag.raf = S.win.requestAnimationFrame(step);
  }

  function move(e) {
    const { lines, from, h } = S.drag;
    const { cols, rows, row, rowGap } = lines;
    S.drag.last = { clientX: e.clientX, clientY: e.clientY };
    autoScroll();
    const dx = e.clientX - S.drag.x;
    const dy = e.clientY - S.drag.y + (S.win.scrollY - S.drag.sy);
    const step = row + rowGap;
    const colStart = cols.starts[from.col - 1];
    const colEnd = cols.ends[from.col + from.span - 2];
    const rowStart =
      rows.starts[from.row - 1] ?? rows.ends.at(-1) + (from.row - rows.starts.length) * step;
    const rowEnd =
      rows.ends[from.row + from.rows - 2] ??
      rows.ends.at(-1) + (from.row + from.rows - 1 - rows.ends.length) * step;
    let { col, span, row: r, rows: n } = from;
    const free = sizeOf(widgetOf(S.drag.id)) !== 'rows' && S.drag.phone;
    if (!h) {
      col = Math.min(Math.max(1, nearest(cols.starts, colStart + dx)), S.drag.cols - span + 1);
      r = Math.max(1, nearest(rows.starts, rowStart + dy, step));
    }
    if (h.includes('e')) span = Math.max(1, nearest(cols.ends, colEnd + dx) - col + 1);
    if (h.includes('w')) {
      const end = from.col + from.span - 1;
      col = Math.min(nearest(cols.starts, colStart + dx), end);
      span = end - col + 1;
    }
    if (h.includes('s') && !free) n = Math.max(1, nearest(rows.ends, rowEnd + dy, step) - r + 1);
    if (h.includes('n') && !free) {
      const end = from.row + from.rows - 1;
      r = Math.min(Math.max(1, nearest(rows.starts, rowStart + dy, step)), end);
      n = end - r + 1;
    }
    span = Math.min(span, S.drag.cols - col + 1);
    const ratio = aspectCorner(S.drag) && ratioOf(widgetOf(S.drag.id)?.aspect);
    if (ratio) {
      const width = cols.ends[col + span - 2] - cols.starts[col - 1];
      n = aspectRows(width, ratio, step);
      if (h.includes('n')) r = Math.max(1, from.row + from.rows - n);
    }
    if (S.drag.maxRows) {
      r = Math.min(r, S.drag.maxRows);
      n = Math.min(n, S.drag.maxRows - r + 1);
    }
    S.drag.pos = { col, span, row: r, rows: n };
    show(S.drag.pos);
  }

  function aspectCorner(d) {
    return !d.phone && /[ns]/.test(d.h) && /[ew]/.test(d.h) && sizeOf(widgetOf(d.id)) === 'aspect';
  }

  function setArea(s, p, phone) {
    s.setProperty(phone ? '--mc' : '--c', p.col);
    s.setProperty(phone ? '--ms' : '--s', p.span);
    s.setProperty(phone ? '--mr' : '--r', p.row);
    s.setProperty(phone ? '--mrs' : '--rs', p.rows);
    s.setProperty('--fr', p.row);
    s.setProperty('--frs', p.rows);
    s.setProperty('--re', p.row + p.rows);
  }

  function show(p) {
    setArea(S.drag.el.style, p, S.drag.phone);
    const items = S.drag.items.map((it) => (it.id === S.drag.id ? { ...it, ...p } : it));
    const { rows, at } = resolveRows(items, 1);
    for (const it of S.drag.items)
      if (it.id !== S.drag.id && at[it.id]) it.el.style.setProperty('--fr', at[it.id].row);
    S.drag.content = Math.max(rows, p.row + p.rows - 1);
    S.drag.sec.style.setProperty('--frows', Math.max(S.drag.min, S.drag.rows, S.drag.content));
    if (S.drag.link) {
      const lead = at[S.drag.link.to];
      if (lead) S.drag.gap = p.row - (lead.row + lead.rows);
    }
  }

  function stop() {
    if (S.drag?.raf) S.win.cancelAnimationFrame(S.drag.raf);
    noSelect(false);
    S.doc.documentElement.removeAttribute('data-flow-hold');
    S.win.removeEventListener('pointermove', move, true);
    S.win.removeEventListener('pointerup', end, true);
    escKeys(cancel, false);
    S.els.sel.classList.remove('is-dragging', 'is-moving');
  }

  function restore() {
    for (const [n, css] of S.drag.saved) n.style.cssText = css;
  }

  function end() {
    const { id, from, pos, phone, places } = S.drag;
    const rows = S.drag.content || 0;
    const auto = !phone && sizeOf(widgetOf(id)) !== 'rows';
    const stray =
      auto &&
      /[ns]/.test(S.drag.h) &&
      Math.abs(pos.rows - from.rows) < STRAY_ROWS &&
      ['col', 'span'].every((k) => pos[k] === from[k]);
    const moved = !stray && ['col', 'span', 'row', 'rows'].some((k) => pos[k] !== from[k]);
    if (!moved) restore();
    const tall = /[ns]/.test(S.drag.h) && pos.rows !== from.rows && !aspectCorner(S.drag);
    const size = !phone && tall && sizeOf(widgetOf(id)) !== 'rows' ? 'rows' : undefined;
    const click = S.drag.click;
    stop();
    S.drag = null;
    if (moved) onplace(id, pos, { phone, places, rows, size });
    else if (click) (setAnchor(click), onpick(click));
  }

  function cancel(e) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    restore();
    stop();
    S.drag = null;
  }

  return { start, setArea };
}
