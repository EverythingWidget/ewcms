/**
 * Which side of its trigger a popover opens on, and how tall it is there (Popover.svelte).
 * `full` is the height its content needs, roomBelow / roomAbove what each side of the trigger
 * has (inside the bounds, 8px from their edges, the tip's gap taken off). Below when it fits
 * there, else above when it fits; neither: the side with more room (below on a tie). It is fully
 * on that side always, never over the trigger, so its tip always points at it: as tall as that
 * side has, its content scrolling inside it, but at least `minH` (on a screen too small for it,
 * it then runs past the bounds' edge, not over the trigger).
 */
export const MIN_H = 160;

export function popoverSide({ full, roomBelow, roomAbove, minH = MIN_H }) {
  const above = full <= roomBelow ? false : full <= roomAbove ? true : roomAbove > roomBelow;
  const room = above ? roomAbove : roomBelow;
  return { above, h: Math.min(full, Math.max(room, minH)) };
}
