/**
 * Where Detach sits on a gap-0 join (overlay-links.js): off the mid-line, so the 12px centre
 * handle and the follow circles (DOT) do not cover the label. Along the bar when the join is
 * wide enough, otherwise just below it, still off the mid-line. Sizes are on the 4px grid.
 */
/** How far Detach sits past the mid-line, px. */
export const DETACH_CLEAR = 16;
/** Keep this much clear of each end of the bar (the corner handles), when sitting on the bar. */
const DETACH_END = 16;

/**
 * `bar`: the join's width, px; `chip`: Detach's width, px. `x` is the left edge from the bar's
 * left; `y` 0: centred on the bar, else that many px below the mid-line.
 */
export function detachPlace(bar, chip = 60) {
  const mid = bar / 2;
  const along = mid - DETACH_CLEAR - DETACH_END >= chip;
  return { x: mid + DETACH_CLEAR, y: along ? 0 : DETACH_CLEAR, from: 'left' };
}
