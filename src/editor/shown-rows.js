import { PHONE_MQ } from '../render/layout/grid.js';

export function shownRows(doc, ids, { phone = false } = {}) {
  const out = {};
  const win = doc?.defaultView;
  if (!win || win.matchMedia(PHONE_MQ).matches !== phone) return out;
  for (const id of ids) {
    const el = doc.querySelector(`[data-widget="${CSS.escape(id)}"]`);
    if (!el || el.hidden) continue;
    const st = win.getComputedStyle(el);
    const row = parseInt(
      el.style.getPropertyValue('--fr') || st.getPropertyValue(phone ? '--mr' : '--r'),
      10,
    );
    const cell = parseFloat(win.getComputedStyle(el.parentElement).getPropertyValue('--cell'));
    const tall = cell > 0 ? Math.ceil(el.getBoundingClientRect().height / cell - 0.01) : 0;
    const flowed = parseInt(el.style.getPropertyValue('--frs'), 10) || 0;
    const stored = el.classList.contains('wgt--auto')
      ? 0
      : parseInt(st.getPropertyValue(phone ? '--mrs' : '--rs'), 10) || 0;
    const rows = Math.max(flowed || stored, tall);
    if (row > 0 && rows > 0) out[id] = { row, rows };
  }
  return out;
}
