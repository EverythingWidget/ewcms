const PAD = 16; // the room left around the area, as scripts/mock.mjs measure() leaves
export function withPopups(box, popups) {
  if (!popups?.length) return box;
  let left = box.x;
  let top = box.y;
  let right = box.x + box.width;
  let bottom = box.y + box.height;
  for (const p of popups) {
    left = Math.min(left, Math.max(0, p.left - PAD / 2));
    top = Math.min(top, Math.max(0, p.top - PAD / 2));
    right = Math.max(right, p.right + PAD);
    bottom = Math.max(bottom, p.bottom + PAD);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}
export const POPUP_RECTS = `(() => {
  const out = [];
  for (const pov of document.querySelectorAll('body > .popover')) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const el of [pov, ...pov.querySelectorAll('*')]) {
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      left = Math.min(left, b.left);
      top = Math.min(top, b.top);
      right = Math.max(right, b.right);
      bottom = Math.max(bottom, b.bottom);
    }
    if (right > left) out.push({ left, top, right, bottom });
  }
  return out;
})()`;
