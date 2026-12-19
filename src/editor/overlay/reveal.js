import { offscreen } from './multi-select.js';

export const OUT_OF_VIEW = {
  edge: (r, vh) => r.bottom < 60 || r.top > vh - 60,
  part: (r, vh) => offscreen(r, vh),
  play: (r, vh) => r.bottom < 0 || r.top > vh * 0.8,
};

export function reveal(el, { when = 'edge', smooth = true } = {}) {
  const win = el?.ownerDocument?.defaultView;
  if (!win) return false;
  if (!OUT_OF_VIEW[when](el.getBoundingClientRect(), win.innerHeight)) return false;
  el.scrollIntoView({ block: 'center', behavior: smooth ? 'smooth' : 'instant' });
  return true;
}

export function locate(bridge, id) {
  const q = CSS.escape(id || '');
  const el = bridge?.doc?.querySelector(
    `[data-sec="${q}"], [data-widget="${q}"], [data-tw="${q}"]`,
  );
  const win = el?.ownerDocument.defaultView;
  if (!win) return;
  const head = [...el.ownerDocument.querySelectorAll('body > header, .site-header')].find((h) =>
    ['fixed', 'sticky'].includes(win.getComputedStyle(h).position),
  );
  const still = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  win.scrollTo({
    top: el.getBoundingClientRect().top + win.scrollY - (head?.offsetHeight || 0),
    behavior: still ? 'instant' : 'smooth',
  });
}
