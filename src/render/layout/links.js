import {
  baseOf,
  hasPhoneArea,
  linkShape,
  MCOLS,
  phoneAreaOf,
  phoneOf,
  phoneStack,
  settleAreas,
  settledDesktop,
} from './grid.js';
import { isObject } from '../is.js';

const halfGap = (g) => Math.sign(g) * Math.round(Math.abs(g) / 2);

function phoneLinkOf(widget, stack) {
  if (hasPhoneArea(phoneOf(widget)) || isObject(phoneOf(widget)?.link))
    return linkShape(phoneOf(widget).link);
  const s = stack && stack.get(widget?.id);
  if (s) return s.link;
  const l = linkShape(baseOf(widget).link);
  return l && { to: l.to, gap: halfGap(l.gap) };
}

export function linkOf(widget, phone = false, widgets) {
  if (!phone) return linkShape(baseOf(widget).link);
  return phoneLinkOf(widget, widgets && phoneStack(widgets));
}

export function settledAreas(widgets, phone = false, stackPhones = true, flow) {
  if (!phone) return settledDesktop(widgets);
  const list = (Array.isArray(widgets) ? widgets : []).filter((widget) => widget?.id);
  const stack = stackPhones ? phoneStack(list, flow) : undefined;
  return settleAreas(
    list.map((widget) => ({
      id: widget.id,
      ...phoneAreaOf(widget, list, stack),
      link: phoneLinkOf(widget, stack),
    })),
    MCOLS,
  );
}

export function makesLoop(widgets, id, to, phone = false) {
  const byId = new Map((widgets || []).map((widget) => [widget?.id, widget]));
  const seen = new Set();
  for (let at = to; at; at = linkOf(byId.get(at), phone, widgets)?.to) {
    if (at === id) return true;
    if (seen.has(at)) return false;
    seen.add(at);
  }
  return false;
}

export function linkProblems(widgets, elsewhere = new Set()) {
  const list = Array.isArray(widgets) ? widgets : [];
  const ids = new Set(list.map((widget) => widget?.id));
  const out = [];
  for (const [phone, key] of [
    [false, 'layout.base.link'],
    [true, 'layout.phone.link'],
  ]) {
    for (const widget of list) {
      const raw = phone ? phoneOf(widget)?.link : baseOf(widget).link;
      if (raw === undefined) continue;
      const l = linkShape(raw);
      const name = `widget "${widget?.id}" ${key}`;
      if (!l) out.push(`${name} must be { "to": "<widget id>", "gap": <whole number of cells> }`);
      else if (l.to === widget.id) out.push(`${name} can't follow the widget itself`);
      else if (!ids.has(l.to))
        out.push(
          elsewhere.has(l.to)
            ? `${name} follows "${l.to}" of another section (links stay in their section)`
            : `${name} follows "${l.to}", which isn't on the page`,
        );
    }
    const byId = new Map(list.map((widget) => [widget?.id, widget]));
    const reported = new Set();
    for (const widget of list) {
      const path = [];
      const on = new Set();
      for (let at = widget?.id; at && byId.has(at); at = linkOf(byId.get(at), phone)?.to) {
        if (on.has(at)) {
          const loop = path.slice(path.indexOf(at));
          const own = !phone || loop.some((x) => hasPhoneArea(phoneOf(byId.get(x))));
          if (loop.length > 1 && own && !loop.some((x) => reported.has(x))) {
            loop.forEach((x) => reported.add(x));
            out.push(`${phone ? 'phone ' : ''}links make a loop: ${[...loop, at].join(' -> ')}`);
          }
          break;
        }
        on.add(at);
        path.push(at);
      }
    }
  }
  return out;
}
