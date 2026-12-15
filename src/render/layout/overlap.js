/**
 * Widgets of a section that certainly sit on top of each other on the grid (`ewcms check` warns
 * for each pair: src/render/validate.js checkSection). Only what the JSON stores counts: a Rows or
 * Aspect widget's stored rows, an Auto widget's first row only (its real height is measured on
 * the page), so an overlap may be missed but never invented.
 *
 *   desktop  the settled areas (./links.js settledAreas): a follower sits under its leader
 *   phone    only widgets with a phone area of their own (the others stack by measured heights)
 *
 * Skipped: widgets switched off (config.enabled: false), on the phone the ones hidden there,
 * a follower whose top depends on an Auto leader's height (or on a leader that is skipped), and a
 * follower with a negative gap and its leader (they overlap on purpose). Layers don't count.
 */
import { baseOf, hasPhoneArea, linkShape, phoneOf, storesRows } from './grid.js';
import { settledAreas } from './links.js';
import { isObject } from '../is.js';

/** The link a widget follows on a grid, as stored (on the phone: its phone link only). */
const ownLink = (widget, phone) => linkShape(phone ? phoneOf(widget)?.link : baseOf(widget).link);

/**
 * The overlapping pairs of a section's widgets: [{ a, b, grid: "desktop" | "phone", rows: [first,
 * last], cols: [first, last] }], a and b their ids in list order, rows and cols the shared cells.
 */
export function overlaps(widgets) {
  const list = (Array.isArray(widgets) ? widgets : []).filter(
    (widget) =>
      isObject(widget) && typeof widget.id === 'string' && widget.config?.enabled !== false,
  );
  return [false, true].flatMap((phone) => gridOverlaps(list, phone));
}

function gridOverlaps(list, phone) {
  const shown = phone ? list.filter((widget) => hasPhoneArea(phoneOf(widget))) : list;
  const byId = new Map(shown.map((widget) => [widget.id, widget]));
  // a top is known when the widget is free, or its leader's top and height are
  const known = new Map();
  const topKnown = (widget, seen = new Set()) => {
    if (known.has(widget.id)) return known.get(widget.id);
    const l = ownLink(widget, phone);
    let ok = true;
    if (l) {
      const lead = byId.get(l.to);
      ok =
        !!lead && !seen.has(widget.id) && storesRows(lead) && topKnown(lead, seen.add(widget.id));
    }
    known.set(widget.id, ok);
    return ok;
  };
  const areas = settledAreas(phone ? list : shown, phone);
  const placed = shown
    .filter((widget) => topKnown(widget) && areas.has(widget.id))
    .map((widget) => ({ widget, area: areas.get(widget.id) }));
  const out = [];
  placed.forEach(({ widget: a, area: p }, i) => {
    for (const { widget: b, area: q } of placed.slice(i + 1)) {
      if (onPurpose(a, b, phone) || onPurpose(b, a, phone)) continue;
      const rows = shared(p.row, p.rows, q.row, q.rows);
      const cols = shared(p.col, p.span, q.col, q.span);
      if (rows && cols)
        out.push({ a: a.id, b: b.id, grid: phone ? 'phone' : 'desktop', rows, cols });
    }
  });
  return out;
}

/** Does `follower` follow `leader` with a negative gap (an overlap on purpose)? */
function onPurpose(follower, leader, phone) {
  const l = ownLink(follower, phone);
  return !!l && l.to === leader.id && l.gap < 0;
}

/** The cells two runs (first, count) share: [first, last], or null. */
function shared(a, n, b, m) {
  const first = Math.max(a, b);
  const last = Math.min(a + n, b + m) - 1;
  return first <= last ? [first, last] : null;
}
