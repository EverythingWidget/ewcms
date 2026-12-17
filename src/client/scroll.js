import { ScrollTrigger, reducedMotion } from './lib/env.js';

const behavior = () => (reducedMotion() ? 'instant' : 'smooth');

export function scrollToTop(instant = true) {
  window.scrollTo({ top: 0, behavior: instant ? 'instant' : behavior() });
}

export function lockScroll(locked) {
  document.documentElement.classList.toggle('is-locked', locked);
}

export function refresh() {
  ScrollTrigger.refresh();
}
