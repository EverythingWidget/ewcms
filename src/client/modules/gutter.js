/**
 * A page about as tall as the window must not shake. Its height follows its width (every row is
 * one cell, width / 120), and a classic scrollbar takes 15px of the width only while the page is
 * taller than the window. At a width where the page is taller than the window without the bar
 * but not with it, the bar appears, the page gets narrower and shorter, the bar goes, the page
 * gets wider and taller, the bar appears: every frame, for as long as the window stays there.
 *
 * Seen when the width of the page's own bar flips with no window resize in between, that is
 * the loop: the html then keeps the bar's room (scrollbar-gutter: stable, set on the html from
 * here: the site's styles leave the browser's scrollbar alone), so the width no longer depends
 * on the page's height. It lets go when the
 * window has moved on (the loop is about one bar wide in the window's width), and a page that
 * never loops never has the gutter (a short page keeps its full width).
 */

/** Width flips (no window resize between) within WINDOW_MS that make it a loop. */
export const FLIPS = 4;
export const WINDOW_MS = 1000;
/** How far the window's height may move before the gutter is let go, px. */
const HEIGHT_MOVE = 120;

/**
 * The loop detector: feed it each state, { iw, ih, cw, now } (the window's inner width and height,
 * the page's width without its bar, a clock in ms). step() answers 'lock' (keep the gutter),
 * 'unlock' (let it go) or null.
 */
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
        // the bar's width is the size of one flip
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

/** Watch the page (once, in main.js); returns a function that stops it. */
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
  // the html's own width changes when its bar comes and goes: that is the loop's every turn
  const ro = new win.ResizeObserver(run);
  ro.observe(root);
  win.addEventListener('resize', run);
  return () => {
    ro.disconnect();
    win.removeEventListener('resize', run);
    root.style.removeProperty('scrollbar-gutter');
  };
}
