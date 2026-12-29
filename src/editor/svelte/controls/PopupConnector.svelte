<script>
  import { tick } from 'svelte';
  import { connectorPath, rectsOverlap } from './popup-connector.js';

  let { kind, id } = $props();

  let d = $state('');
  let color = $derived(kind === 'widget' ? 'var(--c-widget-accent)' : 'var(--c-section-ring)');

  function portal(node) {
    document.body.appendChild(node);
    return {
      destroy() {
        node.remove();
      },
    };
  }

  function sourceEl() {
    if (!id) return null;
    const own = document.querySelector(`[data-popup-source="${CSS.escape(id)}"]`);
    if (own) return own;
    const custom = document.querySelector(`[data-custom-code-location="${CSS.escape(id)}"]`);
    if (custom) return custom.querySelector('.list-item') || custom;
    if (kind === 'section') {
      return document.querySelector(`.card[data-section="${CSS.escape(id)}"]`);
    }
    return document.querySelector(`.widget-card[data-widget-card="${CSS.escape(id)}"]`);
  }

  function headEl(el) {
    if (el?.matches?.('.list-item, [data-popup-source]')) return el;
    return el?.querySelector(kind === 'section' ? '.card__bar' : '.widget-card__open') || el;
  }

  function sourceBox(el) {
    if (!el) return null;
    const card = el.getBoundingClientRect();
    const head = headEl(el);
    if (head === el) return card;
    const h = head.getBoundingClientRect();
    return {
      left: card.left,
      right: card.right,
      width: card.width,
      top: h.top,
      bottom: h.bottom,
      height: h.height,
    };
  }

  function draw() {
    const el = sourceEl();
    const pop = document.querySelector('.settings-popup');
    const panel = document.querySelector('.app__panel');
    const head = pop?.querySelector('.settings-popup__head');
    if (!el || !pop || !head) {
      d = '';
      return false;
    }
    const popBox = pop.getBoundingClientRect();
    if (popBox.left < -1000 || popBox.width <= 0) {
      d = '';
      return false;
    }
    const attach = sourceBox(el);
    const clip = panel?.getBoundingClientRect() ?? {
      left: 0,
      top: 0,
      right: window.innerWidth,
      bottom: window.innerHeight,
    };
    if (!attach || !rectsOverlap(attach, clip)) {
      d = '';
      return true;
    }
    const path = connectorPath(attach, head.getBoundingClientRect(), popBox, {
      left: 0,
      top: 0,
      right: window.innerWidth,
      bottom: window.innerHeight,
    });
    d = path?.d ?? '';
    return !!d;
  }

  let raf = 0;
  function schedule() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      draw();
    });
  }

  $effect(() => {
    kind;
    id;
    let ro = new ResizeObserver(schedule);
    const observe = () => {
      ro.disconnect();
      const el = sourceEl();
      const pop = document.querySelector('.settings-popup');
      const panel = document.querySelector('.app__panel');
      if (el) ro.observe(el);
      if (el) ro.observe(headEl(el));
      if (pop) ro.observe(pop);
      if (panel) ro.observe(panel);
    };
    const onMove = () => schedule();
    document.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    document.addEventListener('pointermove', onMove);
    let cancelled = false;
    const first = async () => {
      observe();
      for (let i = 0; i < 20 && !cancelled; i++) {
        if (draw()) break;
        await tick();
        await new Promise((r) => requestAnimationFrame(r));
      }
      observe();
    };
    first();
    return () => {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
      document.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
      document.removeEventListener('pointermove', onMove);
    };
  });
</script>

<svg
  use:portal
  class="popup-connector"
  style:--pcon-color={color}
  width="100vw"
  height="100vh"
  aria-hidden="true"
>
  {#if d}
    <path {d} />
  {/if}
</svg>

<style>
  .popup-connector {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100vh;
    z-index: var(--z-connector);
    pointer-events: none;
    overflow: visible;
  }

  .popup-connector :global(path) {
    fill: none;
    stroke: var(--pcon-color);
    stroke-width: 2;
    stroke-linecap: butt;
    stroke-linejoin: round;
  }
</style>
