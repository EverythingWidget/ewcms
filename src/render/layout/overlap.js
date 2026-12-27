import { baseOf, hasPhoneArea, hiddenOn, linkShape, phoneOf, storesRows } from './grid.js';
import { settledAreas } from './links.js';
import { isObject } from '../is.js';

const ownLink = (widget, phone) => linkShape(phone ? phoneOf(widget)?.link : baseOf(widget).link);

export function overlaps(widgets, flow) {
  const list = (Array.isArray(widgets) ? widgets : []).filter(
    (widget) =>
      isObject(widget) && typeof widget.id === 'string' && widget.config?.enabled !== false,
  );
  return [false, true].flatMap((phone) =>
    !phone && flow === 'stacked'
      ? []
      : gridOverlaps(
          list.filter((widget) => !hiddenOn(widget, phone)),
          phone,
          flow,
        ),
  );
}

function gridOverlaps(list, phone, flow) {
  const shown = phone ? list.filter((widget) => hasPhoneArea(phoneOf(widget))) : list;
  const byId = new Map(shown.map((widget) => [widget.id, widget]));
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
  const areas = settledAreas(phone ? list : shown, phone, true, flow);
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

function onPurpose(follower, leader, phone) {
  const l = ownLink(follower, phone);
  return !!l && l.to === leader.id && l.gap < 0;
}

function shared(a, n, b, m) {
  const first = Math.max(a, b);
  const last = Math.min(a + n, b + m) - 1;
  return first <= last ? [first, last] : null;
}
