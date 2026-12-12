/**
 * The widget a new one goes under (#102): the one that ends lowest as shown (ties: the later in
 * the list), or `fallback` when none is measured. Pages and item templates share it.
 */
export function lowestShown(ids, shown = {}, fallback = null) {
  let best = null;
  let low = 0;
  for (const id of ids) {
    const s = shown?.[id];
    if (!Number.isInteger(s?.row) || !Number.isInteger(s?.rows) || s.rows <= 0) continue;
    if (s.row + s.rows >= low) {
      best = id;
      low = s.row + s.rows;
    }
  }
  return best ?? fallback;
}

