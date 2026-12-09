const inBox = (el, x, y) => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
};
const layerOf = (el) => parseInt(el.style?.getPropertyValue('--z'), 10) || 0;

export function templateHit(target, sec, x, y, widgets) {
  if (!sec || !target?.contains || target === sec || !target.contains(sec) || !inBox(sec, x, y))
    return target;
  let top = null;
  for (const w of widgets)
    if (!w.hidden && inBox(w, x, y) && (!top || layerOf(w) >= layerOf(top))) top = w;
  return top || sec;
}
