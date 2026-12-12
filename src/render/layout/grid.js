/**
 * The grid's numbers and areas, without the rest of the layout engine (the page's
 * src/client/modules/rows.js imports them): see ./index.js.
 */
import { isObject } from '../is.js';
import { resolveRows } from './flow.js';
export const COLS = 120;
/**
 * Columns of the phone grid (a widget's `phone` area): 60, half of 120, ~6px cells at 390px.
 * A widget without a phone layout of its own stacks there full width (phoneStack).
 */
export const MCOLS = 60;
/** The widest phone (px): at or below it the phone grid and image sizes. */
export const PHONE_MAX = 760;
/** PHONE_MAX as a media query, for matchMedia and an <img> sizes. */
export const PHONE_MQ = `(max-width: ${PHONE_MAX}px)`;
/**
 * The size of a cell in px: a section's content width over its columns, floored to the
 * browser's layout unit (1/64 px) so a column and a row come out exactly as wide as tall
 * (the few px left over are centred). src/client/modules/rows.js sets it as --cell.
 */
export const cellOf = (width, cols = COLS) =>
  width > 0 ? Math.max(1 / 64, Math.floor((width / cols) * 64) / 64) : 0;

const int = (v, min, fallback) => (Number.isInteger(v) && v >= min ? v : fallback);

/** A widget's grid area, completed and kept inside `cols` columns (120; the phone grid's 60). */
export function placeOf(pos, cols = COLS) {
  const col = Math.min(int(pos?.col, 1, 1), cols);
  return {
    col,
    span: Math.min(int(pos?.span, 1, cols), cols - col + 1),
    row: int(pos?.row, 1, 1),
    rows: int(pos?.rows, 1, 1),
  };
}

/** A link as stored, checked for shape only: { to, gap } or null. */
export const linkShape = (l) =>
  isObject(l) && typeof l.to === 'string' && l.to && Number.isInteger(l.gap ?? 0)
    ? { to: l.to, gap: l.gap ?? 0 }
    : null;

/**
 * Where widgets sit with their links resolved at their stored heights: id -> { col, span, row,
 * rows }. `areas`: [{ id, link, ...area }] (the desktop's or the phone's). A widget that follows
 * another sits at its leader's bottom plus the gap, whatever `row` it holds: a follower's stored
 * row is ignored, so a stale one changes nothing.
 */
export function settleAreas(areas, cols = COLS) {
  const { at } = resolveRows(areas, 1);
  return new Map(areas.map((a) => [a.id, { ...placeOf(a, cols), ...at[a.id] }]));
}

/** The desktop grid's settled areas of a section's widgets (settleAreas). */
export const settledDesktop = (widgets) =>
  settleAreas(
    (Array.isArray(widgets) ? widgets : [])
      .filter((widget) => widget?.id)
      .map((widget) => ({
        id: widget.id,
        ...placeOf(baseOf(widget)),
        link: linkShape(baseOf(widget).link),
      })),
  );

/** Does a widget's `phone` hold an area (it can hold only a link)? */
export const hasPhoneArea = (m) => !!m && AREA_KEYS.some((k) => m[k] !== undefined);

/**
 * A desktop area halved onto the phone grid: the cells it covers, half as many (its first
 * column and row rounded down, its last ones up, so it covers at least what it did).
 */
export function halfArea(pos) {
  const p = placeOf(pos);
  const col = Math.floor((p.col - 1) / 2) + 1;
  const end = Math.ceil((p.col + p.span - 1) / 2);
  const row = Math.floor((p.row - 1) / 2) + 1;
  return { col, span: Math.max(1, end - col + 1), row, rows: Math.max(1, Math.ceil(p.rows / 2)) };
}

/** Rows between two widgets stacked on a phone by default (phoneStack): about 26px at 390px. */
export const STACK_GAP = 4;

/** Is a widget's phone layout its own (an area or a link set in the phone view)? */
const ownPhone = (widget) => {
  const m = phoneOf(widget);
  return hasPhoneArea(m) || isObject(m?.link);
};

/**
 * The default phone layout of a section's widgets (`widgets`): the ones without a phone layout
 * of their own (not hidden there or switched off) stack full width in reading order (their
 * desktop top, then left), each following the one before with STACK_GAP rows between them (its
 * desktop gap halved when it follows that one on the desktop too: a caption over an image), so an
 * Auto one that grows pushes the rest down (src/client/modules/rows.js); the first keeps its
 * desktop top halved (rounded up: a gap above it stays one). A Rows widget keeps its desktop shape (its rows over its width). Map
 * id -> { area, link } (link null: the first).
 */
export function phoneStack(widgets) {
  const list = (Array.isArray(widgets) ? widgets : []).filter(
    (widget) =>
      widget?.id &&
      widget.layout?.phone !== null &&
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
    // following the one before on the desktop too: its gap there, halved
    const l = baseOf(widget).link;
    const gap =
      prev && isObject(l) && l.to === prev.id && Number.isInteger(l.gap ?? 0)
        ? Math.sign(l.gap || 0) * Math.round(Math.abs(l.gap || 0) / 2)
        : STACK_GAP;
    // the first: its desktop top halved, rounded up, so a gap above it stays a gap (rounded
    // down, row 2 became row 1: a heading flush under the phone's menu bar)
    const row = prev
      ? Math.max(1, prev.area.row + prev.area.rows + gap)
      : Math.ceil((p.row - 1) / 2) + 1;
    const area = { col: 1, span: MCOLS, row, rows };
    out.set(widget.id, (prev = { area, link: prev ? { to: prev.id, gap } : null, id: widget.id }));
  }
  return out;
}

/**
 * `list` (a section's widgets, or the part of them phoneStack stacks) in reading order: by
 * desktop top (a follower's from its leader), then left, then list order. `widgets`: the
 * section's widgets, for the settled desktop rows (default `list`).
 */
export function readingOrder(list, widgets = list) {
  list = (Array.isArray(list) ? list : []).filter((widget) => widget?.id);
  // the desktop top: a linked widget's from its leader's (stored rows), the stored row else
  const byId = new Map(list.map((widget) => [widget.id, widget]));
  const desk = settledDesktop(widgets);
  const tops = new Map();
  const topOf = (widget, seen = new Set()) => {
    if (tops.has(widget.id)) return tops.get(widget.id);
    const p = placeOf(baseOf(widget));
    const l = baseOf(widget).link;
    const lead = isObject(l) && byId.get(l.to);
    // a follower's own row is ignored: it sits under its leader (even one outside the stack)
    let top = isObject(l) && l.to ? (desk.get(widget.id)?.row ?? p.row) : p.row;
    if (lead && !seen.has(widget.id)) {
      seen.add(widget.id);
      const at = topOf(lead, seen);
      // after its leader in reading order, even overlapping it (a negative gap)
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

/**
 * A widget's area on the phone grid: its own phone area; else, given its section's widgets, its
 * place in their default stack (phoneStack; `stack`: that, when the caller has it); else its
 * desktop area halved.
 */
export function phoneAreaOf(widget, widgets, stack = widgets && phoneStack(widgets)) {
  if (hasPhoneArea(phoneOf(widget))) {
    const m = placeOf(phoneOf(widget), MCOLS);
    // a Rows / Aspect widget's phone area kept from when it was Auto (no rows): its rows derived
    return storesRows(widget) && !isRows(phoneOf(widget).rows)
      ? { ...m, rows: phoneRowsFor(widget, m.span) }
      : m;
  }
  const s = stack && stack.get(widget?.id);
  return s ? s.area : halfArea(baseOf(widget));
}

/*
 * A widget's layout: { base, phone? } (./index.js). base: its area on the page grid
 * { col, span, row, rows? } plus its `link`; phone: what changes on phones, any of the same
 * keys on the phone grid (an area, a link). `rows` is stored only when the
 * widget's height isn't its content's (size "aspect" or "rows"): an auto widget's rows are
 * measured on the page (src/client/modules/rows.js), never stored.
 */
/** The keys of an area. */
export const AREA_KEYS = ['col', 'span', 'row', 'rows'];
/** A widget's base layout ({} without one). */
export const baseOf = (widget) => (isObject(widget?.layout?.base) ? widget.layout.base : {});
/** A widget's phone layout (undefined without one). */
export const phoneOf = (widget) =>
  isObject(widget?.layout?.phone) ? widget.layout.phone : undefined;
/** Does a widget store its rows (its height isn't its content's)? */
export const storesRows = (widget) => widget?.size === 'aspect' || widget?.size === 'rows';

const isRows = (v) => Number.isInteger(v) && v >= 1;

/**
 * The phone rows of a Rows / Aspect widget whose phone area has none (it was Auto when it got
 * that area): a Rows widget's desktop box at its phone width `span` (phoneStack's, there at the
 * full 60), an Aspect widget's desktop rows halved (its ratio sets its height anyway).
 */
export function phoneRowsFor(widget, span = MCOLS) {
  const p = placeOf(baseOf(widget));
  return widget?.size === 'rows'
    ? Math.max(1, Math.round((p.rows * span) / p.span))
    : halfArea(p).rows;
}

/**
 * A widget's stored rows made whole again where its size needs them (Rows / Aspect): its base
 * rows (from 1), and its phone area's when it has one (phoneRowsFor). A widget switched from
 * Auto to Rows kept a phone area without rows, and the page failed its check ("layout.phone.rows
 * must be a whole number from 1"). Rows that aren't whole numbers from 1 are rounded or derived.
 */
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
  if (!storesRows(widget)) delete next.rows;
  return next;
}
/** Merge `patch` into a widget's base (a key set to undefined is removed). */
export function setBase(widget, patch) {
  widget.layout = {
    ...(isObject(widget.layout) ? widget.layout : {}),
    base: tidy(widget, { ...baseOf(widget), ...patch }),
  };
}
/** Merge `patch` into a widget's phone layout; removed when nothing is left (null: removed). */
export function setPhone(widget, patch) {
  const next = patch === null ? {} : tidy(widget, { ...phoneOf(widget), ...patch });
  const layout = { ...(isObject(widget.layout) ? widget.layout : {}) };
  if (Object.keys(next).length) layout.phone = next;
  else delete layout.phone;
  widget.layout = layout;
}
