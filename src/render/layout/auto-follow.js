/**
 * Auto-follow: when the editor places or resizes a widget so its top sits flush on another
 * widget's bottom (their columns overlap), it stores the usual link with gap 0
 * (`{ to, gap: 0 }`). Never on load, never in the renderer or rows.js: only the editor's
 * place / phone place / move. A gapped follow (gap !== 0, set with the circles) stays a
 * follow; only its gap is updated. Moving a gap-0 follow so the edges no longer touch
 * removes the link (the widget stays where it was put). If two bottoms share the top, the
 * one with more shared columns wins, then the higher layer, then later in the section.
 */
import { makesLoop } from './links.js';

/** How many columns of `a` and `b` sit on top of each other (0: they don't). */
export function sharedColumns(a, b) {
  if (!a || !b) return 0;
  return Math.max(0, Math.min(a.col + a.span, b.col + b.span) - Math.max(a.col, b.col));
}

/**
 * Is `follower`'s top edge on `leader`'s bottom edge, with at least one column in common?
 * (gap 0: follower.row === leader.row + leader.rows.)
 */
export function isFlushUnder(leader, follower) {
  if (!leader || !follower) return false;
  return follower.row === leader.row + leader.rows && sharedColumns(leader, follower) > 0;
}

/**
 * The id of the widget `pos` should follow at gap 0, or null. `areas`: the section's widgets
 * as they sit now (`{ id, col, span, row, rows, layer }`). `widgets` and `phone`: for loop
 * checks (same as links.js).
 */
export function pickFlushLeader(id, pos, areas, widgets, phone = false) {
  const list = Array.isArray(areas) ? areas : [];
  const hits = list.filter(
    (a) => a?.id && a.id !== id && isFlushUnder(a, pos) && !makesLoop(widgets, id, a.id, phone),
  );
  hits.sort((a, b) => {
    const share = sharedColumns(b, pos) - sharedColumns(a, pos);
    if (share) return share;
    const layer = (Number.isInteger(b.layer) ? b.layer : 0) - (Number.isInteger(a.layer) ? a.layer : 0);
    if (layer) return layer;
    return list.indexOf(b) - list.indexOf(a);
  });
  return hits[0]?.id ?? null;
}

/**
 * The link to store on the widget just placed at `pos`, or null (free / unlink).
 * `prev` is the link it had before this edit (`{ to, gap }` or null).
 */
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

/**
 * Free widgets now sitting flush under the placed widget, when its bottom row changed.
 * Already-linked widgets are left alone (a gapped follow keeps its leader).
 */
export function autoFollowUnder(placedId, pos, prevBottom, areas, widgets, phone = false, ignoreIds = []) {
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
