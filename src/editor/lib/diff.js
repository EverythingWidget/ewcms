import { set, remove } from './pointer.js';
import { isObject } from '../../render/is.js';

export const clone = (v) => (v === undefined ? undefined : structuredClone(v));
// Equal as data: key order does not matter, a key holding undefined is no key (as in JSON).
export function equal(a, b) {
  if (a === b) return true;
  if (Array.isArray(a))
    return Array.isArray(b) && a.length === b.length && a.every((x, i) => equal(x, b[i]));
  if (!isObject(a) || !isObject(b)) return false;
  const have = (o) => Object.keys(o).filter((k) => o[k] !== undefined);
  const ka = have(a);
  return ka.length === have(b).length && ka.every((k) => equal(a[k], b[k]));
}

export function diff(a, b, path = []) {
  if (equal(a, b)) return [];
  if (isObject(a) && isObject(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].flatMap((k) =>
      k in b ? diff(a[k], b[k], [...path, k]) : [{ path: [...path, k], value: undefined }],
    );
  }
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length)
    return a.flatMap((x, i) => diff(x, b[i], [...path, i]));
  return [{ path, value: clone(b) }];
}

export function patch(obj, ops) {
  let out = clone(obj);
  for (const { path, value } of ops) {
    if (!path.length) out = clone(value);
    else if (value === undefined) remove(out, path);
    else set(out, path, clone(value));
  }
  return out;
}

// Unsaved edits on top of a new copy from disk (a three-way merge). `base` is the copy the edits
// started from, `cur` the edited one, `remote` the new copy. Arrays whose items all carry a
// string `id` (sections, widgets) or `from` (redirects) are matched by that, not by position.
// An edit on an item that disk removed, or a removal of an item that disk changed, has no clear
// place: the disk version stays and the place is added to `conflicts`. Lists without ids (menus,
// paragraphs, the palette) merge by position only when both sides kept their length and order;
// when both changed such a list otherwise, the disk list stays and the list is a conflict.
const IDENTITY = ['id', 'from'];
function identityOf(...lists) {
  const items = lists.flat();
  if (!items.length) return null;
  return (
    IDENTITY.find(
      (k) =>
        items.every((x) => isObject(x) && typeof x[k] === 'string') &&
        lists.every((l) => new Set(l.map((x) => x[k])).size === l.length),
    ) ?? null
  );
}

function mergeList(b, c, r, key, path, conflicts) {
  const at = (list) => new Map(list.map((x) => [x[key], x]));
  const bm = at(b);
  const cm = at(c);
  const rm = at(r);
  const keptOrder = (list, other) =>
    list
      .filter((x) => other.has(x[key]))
      .map((x) => x[key])
      .join('\n');
  // the user moved items (their order differs from the saved one): their order is kept,
  // otherwise disk's order is, as it may have moved things itself
  const reordered = keptOrder(c, bm) !== keptOrder(b, cm);
  const out = [];
  const lost = (id) => conflicts.push([...path, id]);
  const userRemovedDiskChanged = (id) =>
    bm.has(id) && rm.has(id) && !cm.has(id) && !equal(rm.get(id), bm.get(id));
  // items of `source` not placed yet, each after the item that came before it there
  const place = (source, wanted) => {
    for (let i = 0; i < source.length; i++) {
      const id = source[i][key];
      if (out.some((e) => e.id === id) || !wanted(id)) continue;
      let to = 0;
      for (let j = i - 1; j >= 0 && !to; j--) {
        const k = out.findIndex((e) => e.id === source[j][key]);
        if (k >= 0) to = k + 1;
      }
      out.splice(to, 0, { id, item: clone(source[i]) });
    }
  };
  for (const x of reordered ? c : r) {
    const id = x[key];
    const [bx, cx, rx] = [bm.get(id), cm.get(id), rm.get(id)];
    if (!bx)
      out.push({ id, item: clone(x) }); // added by the user, or on disk
    else if (cx && rx) out.push({ id, item: merge(bx, cx, rx, [...path, id], conflicts) });
    else if (userRemovedDiskChanged(id)) {
      lost(id); // the user removed it, disk changed it: it stays
      out.push({ id, item: clone(rx) });
    } else if (!rx && !equal(cx, bx)) lost(id); // the user changed it, disk removed it
  }
  // the other side's additions
  if (reordered) {
    place(r, (id) => !bm.has(id) || userRemovedDiskChanged(id));
    for (const id of bm.keys()) if (userRemovedDiskChanged(id)) lost(id);
  } else {
    place(c, (id) => !bm.has(id));
    for (const id of bm.keys())
      if (cm.has(id) && !rm.has(id) && !equal(cm.get(id), bm.get(id))) lost(id);
  }
  return out.map((e) => e.item);
}

// `b` holds the items of `a` in another order (same length, not equal)
function moved(a, b) {
  if (equal(a, b)) return false;
  const left = [...b];
  return a.every((x) => {
    const i = left.findIndex((y) => equal(x, y));
    if (i < 0) return false;
    left.splice(i, 1);
    return true;
  });
}

export function merge(base, cur, remote, path = [], conflicts = []) {
  if (equal(cur, base)) return clone(remote);
  if (equal(remote, base) || equal(cur, remote)) return clone(cur);
  if (isObject(base) && isObject(cur) && isObject(remote)) {
    const out = {};
    for (const k of new Set([...Object.keys(remote), ...Object.keys(cur)])) {
      const v = merge(base[k], cur[k], remote[k], [...path, k], conflicts);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(base) && Array.isArray(cur) && Array.isArray(remote)) {
    const key = identityOf(base, cur, remote);
    if (key) return mergeList(base, cur, remote, key, path, conflicts);
    // No ids to match by: items only merge by position while neither side added, removed or
    // moved an item. Otherwise there is no clear place for the edit: the disk list stays.
    if (
      base.length === cur.length &&
      cur.length === remote.length &&
      !moved(base, cur) &&
      !moved(base, remote)
    )
      return cur.map((x, i) => merge(base[i], x, remote[i], [...path, i], conflicts));
    conflicts.push(path);
    return clone(remote);
  }
  return clone(cur); // both changed it, or no way to match: the user's edit stays on top
}
