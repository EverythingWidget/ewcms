import { isObject } from '../../render/is.js';
import { diff, equal } from './diff.js';

const byId = (list) =>
  new Map((Array.isArray(list) ? list : []).filter((x) => x?.id).map((x) => [x.id, x]));

function shape(w) {
  const { layout, ...rest } = w || {};
  const base = { ...(layout?.base || {}) };
  delete base.row;
  if (w?.size !== 'rows' && w?.size !== undefined) delete base.rows;
  if (isObject(base.link)) base.link = base.link.to;
  return { ...rest, base };
}
const phoneOf = (w) => w?.layout?.phone;

function sectionEdits(a = [], b = []) {
  const A = byId(a);
  const B = byId(b);
  let n = 0;
  for (const id of A.keys()) if (!B.has(id)) n++;
  for (const [id, s] of B) {
    const was = A.get(id);
    if (!was) {
      n++;
      continue;
    }
    const { widgets: wa = [], ...ra } = was;
    const { widgets: wb = [], ...rb } = s;
    let real = 0;
    let tidy = false;
    const WA = byId(wa);
    const WB = byId(wb);
    for (const wid of WA.keys()) if (!WB.has(wid)) real++;
    for (const [wid, w] of WB) {
      const v = WA.get(wid);
      if (!v) real++;
      else if (!equal(shape(v), shape(w))) real++;
      else if (!equal(v, w)) {
        const pa = phoneOf(v);
        const pb = phoneOf(w);
        if (pa && pb && !equal({ ...pa, rows: 0, link: 0 }, { ...pb, rows: 0, link: 0 })) real++;
        else tidy = true;
      }
    }
    const order = (l) => l.map((x) => x?.id).filter((x) => WA.has(x) && WB.has(x));
    if (!equal(order(wa), order(wb))) real++;
    const own = (r) => ({
      ...r,
      rows: undefined,
      phone: r.phone && { ...r.phone, rows: undefined },
    });
    if (!equal(own(ra), own(rb))) real++;
    else if (!equal(ra, rb) && !real) tidy = true;
    n += real || (tidy ? 1 : 0);
  }
  return n;
}

export function countEdits(before, after, name = '') {
  if (equal(before, after)) return 0;
  if (!isObject(before) || !isObject(after)) return 1;
  let n = 0;
  if (Array.isArray(before.sections) || Array.isArray(after.sections))
    n += sectionEdits(before.sections, after.sections);
  const page = /^pages\//.test(name);
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  keys.delete('sections');
  for (const k of keys) {
    const a = before[k];
    const b = after[k];
    if (equal(a, b)) continue;
    if (page && k !== 'meta') n++;
    else if (isObject(a) && isObject(b)) {
      const paths = new Set(diff(a, b).map((op) => op.path[0]));
      n += paths.size;
    } else n++;
  }
  return Math.max(1, n);
}
