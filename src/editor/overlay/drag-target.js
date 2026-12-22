export const SLACK = 4;

export function dropTarget(lists, from, y) {
  const list = lists.find((l) => y >= l.top - SLACK && y <= l.bottom + SLACK);
  if (!list) return null;
  const k = list.items.filter((r) => (r.top + r.bottom) / 2 < y).length;
  const n = list.items.length;
  const line = k < n ? { j: k, side: 'before' } : { j: n - 1, side: 'after' };
  if (list.at !== from.at) return { at: list.at, to: k, line: n ? line : { j: 0, side: 'before' } };
  const to = k > from.j ? k - 1 : k;
  return to === from.j ? null : { at: list.at, to, line };
}
