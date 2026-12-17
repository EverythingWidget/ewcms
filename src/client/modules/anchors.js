import { reducedMotion } from '../lib/env.js';

const SETTLE_MS = 2500;
const STOP = ['wheel', 'touchstart', 'keydown', 'pointerdown'];

function target(view) {
  let id = location.hash.slice(1);
  if (!id) return null;
  try {
    id = decodeURIComponent(id);
  } catch {
    return null;
  }
  return view.querySelector(`.sec[id="${CSS.escape(id)}"]`);
}

const offset = (el) =>
  el.getBoundingClientRect().top - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0);

export function anchors(view) {
  let frame = 0;
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    STOP.forEach((e) => window.removeEventListener(e, stop, true));
  };

  const settle = (el) => {
    const until = performance.now() + SETTLE_MS;
    STOP.forEach((e) => window.addEventListener(e, stop, { capture: true, passive: true }));
    const tick = () => {
      if (!el.isConnected || performance.now() > until) return stop();
      const d = offset(el);
      if (Math.abs(d) > 1) window.scrollTo({ top: window.scrollY + d, behavior: 'instant' });
      frame = requestAnimationFrame(tick);
    };
    tick();
  };
  const first = target(view);
  if (first) settle(first);

  const onHash = () => {
    stop();
    target(view)?.scrollIntoView({
      behavior: reducedMotion() ? 'instant' : 'smooth',
      block: 'start',
    });
  };
  window.addEventListener('router:hash', onHash);
  return () => {
    stop();
    window.removeEventListener('router:hash', onHash);
  };
}
