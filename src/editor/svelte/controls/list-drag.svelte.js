import { tick } from 'svelte';
import { SLACK, dropTarget } from '../../overlay/drag-target.js';

const EDGE = 32;
const SPEED = 12;

export function itemsOf(el, sel, at = 0) {
  const r = el.getBoundingClientRect();
  const items = [...el.querySelectorAll(`:scope > ${sel}`)].map((item) => {
    const b = item.getBoundingClientRect();
    return { top: b.top, bottom: b.bottom };
  });
  return { at, top: r.top, bottom: r.bottom, items };
}

function scrollerOf(el) {
  for (let n = el.parentElement; n; n = n.parentElement)
    if (/(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight)
      return n;
  return document.scrollingElement;
}

export function listDrag(opts) {
  let drag = $state(null);
  const shape = () => opts.shape?.() ?? '';

  function grab(e, info) {
    if (e.button !== 0) return;
    e.preventDefault();
    const scroller = scrollerOf(opts.scroller?.(e) ?? e.currentTarget);
    drag = {
      at: 0,
      ...info,
      y: e.clientY,
      py: e.clientY,
      dy: 0,
      moving: false,
      over: null,
      lists: opts.lists(),
      shape: shape(),
      scroller,
      top0: scroller.scrollTop,
      raf: 0,
    };
    window.addEventListener('pointermove', follow);
    window.addEventListener('pointerup', drop, { once: true });
    window.addEventListener('pointercancel', cancel, { once: true });
    window.addEventListener('keydown', escape, true);
    scroller.addEventListener('scroll', place);
  }
  function place() {
    if (!drag) return;
    const scrolled = drag.scroller.scrollTop - drag.top0;
    const dy = drag.py - drag.y + scrolled;
    if (!drag.moving && Math.abs(dy) < SLACK) return;
    if (!drag.moving && opts.grabbing) document.documentElement.classList.add('is-grabbing');
    drag.moving = true;
    drag.dy = dy;
    drag.over = dropTarget(drag.lists, drag, drag.py + scrolled);
  }
  function follow(e) {
    drag.py = e.clientY;
    place();
    if (opts.edgeScroll && drag.moving && !drag.raf) drag.raf = requestAnimationFrame(edge);
  }
  function edge() {
    if (!drag) return;
    drag.raf = 0;
    const s = drag.scroller;
    const r =
      s === document.scrollingElement ? { top: 0, bottom: innerHeight } : s.getBoundingClientRect();
    const v =
      drag.py < r.top + EDGE
        ? -Math.ceil(((r.top + EDGE - drag.py) / EDGE) * SPEED)
        : drag.py > r.bottom - EDGE
          ? Math.ceil(((drag.py - r.bottom + EDGE) / EDGE) * SPEED)
          : 0;
    if (!v) return;
    const before = s.scrollTop;
    s.scrollTop += Math.max(-SPEED, Math.min(SPEED, v));
    if (s.scrollTop !== before) drag.raf = requestAnimationFrame(edge);
  }
  function stop() {
    window.removeEventListener('pointermove', follow);
    window.removeEventListener('pointerup', drop);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('keydown', escape, true);
    document.documentElement.classList.remove('is-grabbing');
    const d = drag;
    if (d) {
      d.scroller.removeEventListener('scroll', place);
      cancelAnimationFrame(d.raf);
    }
    drag = null;
    if (d?.moving && opts.swallowClick) {
      const swallow = (e) => (e.stopPropagation(), e.preventDefault());
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, true));
    }
    return d;
  }
  const cancel = () => stop();
  function escape(e) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    stop();
  }
  function drop() {
    const d = stop();
    if (!d?.moving || !d.over || d.shape !== shape()) return;
    opts.ondrop(d);
  }

  async function nudge(e, j) {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    e.stopPropagation();
    const to = j + (e.key === 'ArrowUp' ? -1 : 1);
    if (to < 0 || to >= opts.count()) return;
    opts.onmove(j, to);
    await tick();
    opts.focus?.(to);
  }

  $effect(() => () => drag && stop());

  return {
    get drag() {
      return drag;
    },
    grab,
    nudge,
    dropAt: (j, at = 0) =>
      drag?.moving && drag.over?.at === at && drag.over.line.j === j
        ? `is-drop-${drag.over.line.side}`
        : '',
  };
}
