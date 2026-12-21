export function watchNavHeight(doc = document) {
  const root = doc.documentElement;
  const win = doc.defaultView;
  let last = '';
  const set = () => {
    const head = doc.querySelector('[data-header]');
    const cs = head && win.getComputedStyle(head);
    const floats = cs && cs.display !== 'none' && /^(fixed|absolute)$/.test(cs.position);
    const h = floats ? Math.max(0, head.offsetTop + head.offsetHeight) : 0;
    const v = `${h}px`;
    if (v === last) return;
    last = v;
    root.style.setProperty('--nav-h', v);
  };
  set();
  const head = doc.querySelector('[data-header]');
  const ro = head && 'ResizeObserver' in win ? new win.ResizeObserver(set) : null;
  if (ro) ro.observe(head);
  const mo = head && 'MutationObserver' in win ? new win.MutationObserver(set) : null;
  mo?.observe(head, { attributes: true, attributeFilter: ['data-position', 'data-overlay'] });
  win.addEventListener('resize', set);
  return () => {
    ro?.disconnect();
    mo?.disconnect();
    win.removeEventListener('resize', set);
  };
}

export function watchHeaderOverlay(doc = document) {
  const win = doc.defaultView;
  const head = doc.querySelector('[data-header]');
  if (!head || !win) return () => {};
  let scrolled = null;
  const update = () => {
    const next = head.hasAttribute('data-overlay') && win.scrollY > 0;
    if (next === scrolled) return;
    scrolled = next;
    head.toggleAttribute('data-scrolled', next);
  };
  update();
  win.addEventListener('scroll', update, { passive: true });
  const mo = 'MutationObserver' in win ? new win.MutationObserver(update) : null;
  mo?.observe(head, { attributes: true, attributeFilter: ['data-overlay'] });
  return () => {
    mo?.disconnect();
    win.removeEventListener('scroll', update);
  };
}
