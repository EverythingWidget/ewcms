import { isObject } from '../is.js';
import { resolveRows, stackedRows } from './flow.js';
export const COLS = 120;
export const MCOLS = 60;
export const PHONE_MAX = 760;
export const PHONE_MQ = `(max-width: ${PHONE_MAX}px)`;
export const SHOW_ON = ['all', 'desktop', 'phone'];

export function showOnOf(widget) {
  if (widget?.showOn === 'desktop' || widget?.showOn === 'phone') return widget.showOn;
  return widget?.layout?.phone === null ? 'desktop' : 'all';
}

export const hiddenOn = (widget, phone) => showOnOf(widget) === (phone ? 'desktop' : 'phone');

export const cellOf = (width, cols = COLS) =>
  width > 0 ? Math.max(1 / 64, Math.floor((width / cols) * 64) / 64) : 0;

const int = (v, min, fallback) => (Number.isInteger(v) && v >= min ? v : fallback);

export function placeOf(pos, cols = COLS) {
  const col = Math.min(int(pos?.col, 1, 1), cols);
  return {
    col,
    span: Math.min(int(pos?.span, 1, cols), cols - col + 1),
    row: int(pos?.row, 1, 1),
    rows: int(pos?.rows, 1, 1),
  };
}

export const linkShape = (l) =>
  isObject(l) && typeof l.to === 'string' && l.to && Number.isInteger(l.gap ?? 0)
    ? { to: l.to, gap: l.gap ?? 0 }
    : null;

export function settleAreas(areas, cols = COLS) {
  const { at } = resolveRows(areas, 1);
  return new Map(areas.map((a) => [a.id, { ...placeOf(a, cols), ...at[a.id] }]));
}

export const settledDesktop = (widgets, flow) => {
  const list = (Array.isArray(widgets) ? widgets : []).filter((widget) => widget?.id);
  const areas = list.map((widget) => ({
    id: widget.id,
    ...placeOf(baseOf(widget)),
    link: linkShape(baseOf(widget).link),
  }));
  if (flow === 'stacked') {
    const at = stackedRows(areas);
    for (const area of areas) {
      const row = at[area.id]?.row;
      if (row) area.row = row;
    }
  }
  return settleAreas(areas);
};

export const hasPhoneArea = (m) => !!m && AREA_KEYS.some((k) => m[k] !== undefined);

export function halfArea(pos) {
  const p = placeOf(pos);
  const col = Math.floor((p.col - 1) / 2) + 1;
  const end = Math.ceil((p.col + p.span - 1) / 2);
  const row = Math.floor((p.row - 1) / 2) + 1;
  return { col, span: Math.max(1, end - col + 1), row, rows: Math.max(1, Math.ceil(p.rows / 2)) };
}

const STACK_GAP = 4;

const ownPhone = (widget) => {
  const m = phoneOf(widget);
  return hasPhoneArea(m) || isObject(m?.link);
};

export function phoneStack(widgets) {
  const list = (Array.isArray(widgets) ? widgets : []).filter(
    (widget) =>
      widget?.id &&
      showOnOf(widget) !== 'desktop' &&
      widget.config?.enabled !== false &&
      !ownPhone(widget),
  );
  const order = readingOrder(list, widgets);
  const out = new Map();
  let prev = null;
  for (const widget of order) {
    const p = placeOf(baseOf(widget));
    const rows =
      widget.size === 'rows'
        ? Math.max(1, Math.round((p.rows * MCOLS) / p.span))
        : halfArea(p).rows;
    const l = baseOf(widget).link;
    const gap =
      prev && isObject(l) && l.to === prev.id && Number.isInteger(l.gap ?? 0)
        ? Math.sign(l.gap || 0) * Math.round(Math.abs(l.gap || 0) / 2)
        : STACK_GAP;
    // Round up. Rounding down put a row-2 widget on row 1, under the phone menu.
    const row = prev
      ? Math.max(1, prev.area.row + prev.area.rows + gap)
      : Math.ceil((p.row - 1) / 2) + 1;
    const area = { col: 1, span: MCOLS, row, rows };
    out.set(widget.id, (prev = { area, link: prev ? { to: prev.id, gap } : null, id: widget.id }));
  }
  return out;
}

export function readingOrder(list, widgets = list, flow) {
  list = (Array.isArray(list) ? list : []).filter((widget) => widget?.id);
  const byId = new Map(list.map((widget) => [widget.id, widget]));
  const desk = settledDesktop(widgets, flow);
  const tops = new Map();
  const topOf = (widget, seen = new Set()) => {
    if (tops.has(widget.id)) return tops.get(widget.id);
    const p = placeOf(baseOf(widget));
    const l = baseOf(widget).link;
    const lead = isObject(l) && byId.get(l.to);
    let top = isObject(l) && l.to ? (desk.get(widget.id)?.row ?? p.row) : p.row;
    if (lead && !seen.has(widget.id)) {
      seen.add(widget.id);
      const at = topOf(lead, seen);
      // Stay after the leader even when the gap is negative.
      top = Math.max(at + placeOf(baseOf(lead)).rows + (Number(l.gap) || 0), at + 0.5);
    }
    tops.set(widget.id, top);
    return top;
  };
  return list
    .map((widget, i) => ({ widget, i, top: topOf(widget), col: placeOf(baseOf(widget)).col }))
    .sort((x, y) => x.top - y.top || x.col - y.col || x.i - y.i)
    .map((x) => x.widget);
}

export function phoneAreaOf(widget, widgets, stack = widgets && phoneStack(widgets)) {
  if (hasPhoneArea(phoneOf(widget))) {
    const m = placeOf(phoneOf(widget), MCOLS);
    return storesRows(widget) && !isRows(phoneOf(widget).rows)
      ? { ...m, rows: phoneRowsFor(widget, m.span) }
      : m;
  }
  const s = stack && stack.get(widget?.id);
  return s ? s.area : halfArea(baseOf(widget));
}

export const AREA_KEYS = ['col', 'span', 'row', 'rows'];
export const baseOf = (widget) => (isObject(widget?.layout?.base) ? widget.layout.base : {});
export const phoneOf = (widget) =>
  isObject(widget?.layout?.phone) ? widget.layout.phone : undefined;
export const storesRows = (widget) => widget?.size === 'aspect' || widget?.size === 'rows';
export const isVerticalDivider = (widget) =>
  widget?.type === 'divider' && widget?.config?.direction === 'vertical';
const allowsRows = (widget) => storesRows(widget) || isVerticalDivider(widget);

const isRows = (v) => Number.isInteger(v) && v >= 1;

function phoneRowsFor(widget, span = MCOLS) {
  const p = placeOf(baseOf(widget));
  return widget?.size === 'rows'
    ? Math.max(1, Math.round((p.rows * span) / p.span))
    : halfArea(p).rows;
}

export function fitRows(widget) {
  if (!storesRows(widget) || !isObject(widget?.layout)) return widget;
  const b = baseOf(widget);
  if (!isRows(b.rows)) setBase(widget, { rows: Math.max(1, Math.round(Number(b.rows)) || 1) });
  const m = phoneOf(widget);
  if (hasPhoneArea(m) && !isRows(m.rows))
    setPhone(widget, { rows: phoneRowsFor(widget, placeOf(m, MCOLS).span) });
  return widget;
}

function tidy(widget, o) {
  const next = { ...o };
  for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
  if (!allowsRows(widget)) delete next.rows;
  return next;
}
export function setBase(widget, patch) {
  widget.layout = {
    ...(isObject(widget.layout) ? widget.layout : {}),
    base: tidy(widget, { ...baseOf(widget), ...patch }),
  };
}
export function setPhone(widget, patch) {
  const next = patch === null ? {} : tidy(widget, { ...phoneOf(widget), ...patch });
  const layout = { ...(isObject(widget.layout) ? widget.layout : {}) };
  if (Object.keys(next).length) layout.phone = next;
  else delete layout.phone;
  widget.layout = layout;
}
