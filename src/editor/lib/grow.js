import { cubicOut } from 'svelte/easing';
import { T } from '../ui-tokens.js';

export const OPEN = { duration: parseFloat(T.durBase), ease: 'power2.out' };

export function expandClip(node) {
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return { duration: 0 };
  const w = node.offsetWidth;
  return {
    duration: OPEN.duration * 1000,
    easing: cubicOut,
    css: (t) => 'width: ' + (t * w) + 'px; opacity: ' + t + '; overflow: hidden;',
  };
}

export function grow(node) {
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return { duration: 0 };
  const h = node.offsetHeight;
  return {
    duration: OPEN.duration * 1000,
    easing: cubicOut,
    css: (t) => `height: ${t * h}px; opacity: ${t}; overflow: hidden;`,
  };
}
