// a classic scrollbar takes about 15px only while the page is taller than the window, which can oscillate every frame; scrollbar-gutter: stable breaks that loop

export const FLIPS = 4;
export const WINDOW_MS = 1000;
const HEIGHT_MOVE = 120;

export function createGutterGuard() {
  let prev = null;
  let flips = [];
  let lock = null;
  return {
    get locked() {
      return !!lock;
    },
    step(s) {
      const last = prev;
      prev = s;
      if (!last) return null;
      const resized = s.iw !== last.iw || s.ih !== last.ih;
      if (resized) flips = [];
      else if (s.cw !== last.cw) flips = [...flips, s.now].filter((t) => s.now - t <= WINDOW_MS);
      if (!lock) {
        if (flips.length < FLIPS) return null;
        flips = [];
        lock = { iw: s.iw, ih: s.ih, bar: Math.abs(s.cw - last.cw) || 15 };
        return 'lock';
      }
      if (
        resized &&
        (Math.abs(s.iw - lock.iw) > 2 * lock.bar || Math.abs(s.ih - lock.ih) > HEIGHT_MOVE)
      ) {
        lock = null;
        return 'unlock';
      }
      return null;
    },
  };
}

export function watchGutter(win = window) {
  const root = win.document.documentElement;
  const guard = createGutterGuard();
  const run = () => {
    const act = guard.step({
      iw: win.innerWidth,
      ih: win.innerHeight,
      cw: root.clientWidth,
      now: win.performance.now(),
    });
    if (act === 'lock') root.style.scrollbarGutter = 'stable';
    else if (act === 'unlock') root.style.removeProperty('scrollbar-gutter');
  };
  run();
  const ro = new win.ResizeObserver(run);
  ro.observe(root);
  win.addEventListener('resize', run);
  return () => {
    ro.disconnect();
    win.removeEventListener('resize', run);
    root.style.removeProperty('scrollbar-gutter');
  };
}
