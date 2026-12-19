// Ties go to the later widget in the list.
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

