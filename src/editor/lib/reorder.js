export function moveAt(list, from, to) {
  const out = [...list];
  if (from < 0 || from >= out.length) return out;
  const at = Math.max(0, Math.min(to, out.length - 1));
  if (at === from) return out;
  out.splice(at, 0, ...out.splice(from, 1));
  return out;
}

export function movedIndex(i, from, to) {
  if (i === from) return to;
  if (from < i && to >= i) return i - 1;
  if (from > i && to <= i) return i + 1;
  return i;
}
