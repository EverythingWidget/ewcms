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

/** Width: a fixed px, 'anchor' (at least the trigger, `min`), or 'fit' (at least the
 *  trigger, as wide as the content, at most the pane minus 8px inset each side). */
export function popoverWidth({ width, min = 190, triggerW, contentW, maxW }) {
  if (width === 'fit') return Math.min(Math.max(triggerW, contentW), maxW);
  if (width === 'anchor') return Math.max(triggerW, min);
  return width;
}

/** The pane's max width for a fit popover: 8px inset on both sides. */
export function popoverMaxWidth(box, edge = 8) {
  return Math.floor((box.width ?? box.right - box.left) - edge * 2);
}

/** Left edge: start / center / end on the trigger, then clamped `edge` inside the pane. */
export function popoverLeft({ align = 'center', triggerLeft, triggerW, w, box, edge = 8 }) {
  let left =
    align === 'end'
      ? triggerLeft + triggerW - w
      : align === 'start'
        ? triggerLeft
        : triggerLeft + triggerW / 2 - w / 2;
  left = Math.min(left, box.right - edge - w);
  left = Math.max(left, box.left + edge);
  return left;
}

/**
 * The rect a popover with a tip sits under: the trigger's one icon when it has one (the tip
 * points at the icon), else the trigger. `whole`: always the whole trigger, so the popup starts
 * below all of it (a wide button whose icon sits in its middle).
 */
export function popoverTarget({ trigger, icon, whole = false }) {
  return whole || !icon ? trigger : icon;
}
