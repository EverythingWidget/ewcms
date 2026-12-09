import { gsap } from 'gsap';
import { T } from '../ui-tokens.js';
import { OPEN } from './grow.js';

export const SLIDE = { duration: parseFloat(T.durBase), ease: OPEN.ease };
export const FADE = parseFloat(T.durFast);

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const running = new WeakMap();

const shows = (box) =>
  [...box.childNodes]
    .filter((n) => !(n.dataset && 'slide' in n.dataset))
    .map((n) => n.outerHTML ?? n.textContent)
    .join('');

function layer(host, box) {
  const el = document.createElement('div');
  el.dataset.slide = '';
  el.inert = true;
  el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    overflow: 'clip',
    pointerEvents: 'none',
    visibility: 'visible',
  });
  const h = host.getBoundingClientRect();
  const r = box.getBoundingClientRect();
  const html = shows(box);
  const scroll = box.scrollTop;
  const copy = box.cloneNode(true);
  for (const n of [copy, ...copy.querySelectorAll('[id]')]) n.removeAttribute('id');
  for (const d of copy.querySelectorAll('dialog')) d.remove();
  const left = r.left - h.left - host.clientLeft + host.scrollLeft;
  Object.assign(copy.style, {
    position: 'absolute',
    margin: '0',
    boxSizing: 'border-box',
    overflow: 'hidden', // not clip: the copy keeps its scroll position
    visibility: '',
    left: `${left}px`,
    top: `${r.top - h.top - host.clientTop + host.scrollTop}px`,
    width: `${r.width}px`,
    height: `${r.height}px`,
  });
  el.append(copy);
  return {
    el,
    size: (w, ht) => Object.assign(el.style, { width: `${w}px`, height: `${ht}px` }),
    applyScroll: () => void (scroll && (copy.scrollTop = scroll)),
    slide: (from, to, tl) => tl.fromTo(copy, { left: left + from }, { left: left + to }, 0),
    changed: () => !box.isConnected || shows(box) !== html,
  };
}

export function swapView(host, box = host) {
  running.get(host)?.();
  if (!host || !box || still()) return () => {};
  const before = { w: host.clientWidth, h: host.clientHeight };
  const out = layer(host, box);
  out.el.style.zIndex = '4';
  return (dir = 1) => {
    if (!box.isConnected) return;
    const prevPosition = host.style.position;
    const prevVisibility = host.style.visibility;
    const inn = layer(host, box);
    inn.el.style.zIndex = '3';
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    const w = Math.max(before.w, host.clientWidth);
    const h = Math.max(before.h, host.clientHeight);
    out.size(w, h);
    inn.size(w, h);
    host.style.visibility = 'hidden';
    host.append(out.el, inn.el);
    out.applyScroll();
    inn.applyScroll();
    const tl = gsap.timeline({ defaults: { ...SLIDE, force3D: false }, onComplete: () => end() });
    out.slide(0, -dir * w, tl);
    inn.slide(dir * w, 0, tl);
    tl.call(
      () => {
        if (!inn.changed()) return;
        host.style.visibility = prevVisibility;
        tl.to(inn.el, { opacity: 0, duration: FADE, ease: 'none' }, SLIDE.duration - FADE);
      },
      [],
      SLIDE.duration - FADE,
    );
    function end() {
      tl.kill();
      out.el.remove();
      inn.el.remove();
      host.style.visibility = prevVisibility;
      host.style.position = prevPosition;
      running.delete(host);
    }
    running.set(host, end);
  };
}
