export const MIN_TEXT_PX = 11;

export function textSizes(doc) {
  const out = {};
  if (!doc?.querySelectorAll) return out;
  const win = doc.defaultView;
  if (!win) return out;
  for (const w of doc.querySelectorAll('.sec--item > .wgt[data-tw]')) {
    const id = w.dataset.tw;
    const walker = doc.createTreeWalker(w, 4);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim() || !n.parentElement) continue;
      const px = parseFloat(win.getComputedStyle(n.parentElement).fontSize);
      if (!Number.isFinite(px)) continue;
      const r = Math.round(px * 2) / 2;
      if (out[id] === undefined || r < out[id]) out[id] = r;
    }
  }
  return out;
}

export function sizeLine(px) {
  if (px === undefined) return '';
  return px < MIN_TEXT_PX
    ? `Text ${px} px here: under ${MIN_TEXT_PX} px, hard to read`
    : `Text ${px} px here`;
}
