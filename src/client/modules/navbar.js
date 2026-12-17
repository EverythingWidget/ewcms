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
  win.addEventListener('resize', set);
  return () => {
    ro?.disconnect();
    win.removeEventListener('resize', set);
  };
}
