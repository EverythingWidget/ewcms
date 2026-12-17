import { makesLoop } from './links.js';

export function sharedColumns(a, b) {
  if (!a || !b) return 0;
  return Math.max(0, Math.min(a.col + a.span, b.col + b.span) - Math.max(a.col, b.col));
}

export function isFlushUnder(leader, follower) {
  if (!leader || !follower) return false;
  return follower.row === leader.row + leader.rows && sharedColumns(leader, follower) > 0;
}

export function pickFlushLeader(id, pos, areas, widgets, phone = false) {
  const list = Array.isArray(areas) ? areas : [];
  const hits = list.filter(
    (a) => a?.id && a.id !== id && isFlushUnder(a, pos) && !makesLoop(widgets, id, a.id, phone),
  );
  hits.sort((a, b) => {
    const share = sharedColumns(b, pos) - sharedColumns(a, pos);
    if (share) return share;
    const layer =
      (Number.isInteger(b.layer) ? b.layer : 0) - (Number.isInteger(a.layer) ? a.layer : 0);
    if (layer) return layer;
    return list.indexOf(b) - list.indexOf(a);
  });
  return hits[0]?.id ?? null;
}

export function autoFollowLink(prev, id, pos, areas, widgets, phone = false) {
  const to = pickFlushLeader(id, pos, areas, widgets, phone);
  if (to) return { to, gap: 0 };
  if (prev && prev.gap !== 0) {
    const lead = (areas || []).find((a) => a?.id === prev.to);
    if (!lead) return null;
    return { to: prev.to, gap: pos.row - (lead.row + lead.rows) };
  }
  return null;
}

export function autoFollowUnder(
  placedId,
  pos,
  prevBottom,
  areas,
  widgets,
  phone = false,
  ignoreIds = [],
) {
  if (!Number.isInteger(prevBottom) || pos.row + pos.rows === prevBottom) return [];
  const skip = new Set(ignoreIds);
  const out = [];
  for (const a of areas || []) {
    if (!a?.id || a.id === placedId || a.link || skip.has(a.id)) continue;
    if (!isFlushUnder(pos, a)) continue;
    if (makesLoop(widgets, a.id, placedId, phone)) continue;
    out.push({ id: a.id, link: { to: placedId, gap: 0 } });
  }
  return out;
}
