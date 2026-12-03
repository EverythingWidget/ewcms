<!--
  The line from the open widget row or section card to its settings pop-up
  (SettingsPopup.svelte, which draws it): one fixed SVG over the window (portalled to
  document.body, pointer-events none, under the pop-up, never on top). Geometry is in
  lib/popup-connector.js. It follows a drag, a panel scroll, a resize and a
  row change (rAF-throttled, ResizeObserver); it hides when the source is
  scrolled out of the panel, or the pop-up closes.
    kind  'widget' | 'section'
    id    the widget's or the section's id, or a Custom code slot id (`custom-code:…`)
-->
<script>
  import { tick } from 'svelte';
  import { connectorPath, rectsOverlap } from '../lib/popup-connector.js';

  let { kind, id } = $props();

  let d = $state('');
  let color = $derived(kind === 'section' ? 'var(--c-section-ring)' : 'var(--c-widget-accent)');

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
    // a Custom code ListItemRow (data-custom-code-slot on the <li> or the row)
    const custom = document.querySelector(`[data-custom-code-slot="${CSS.escape(id)}"]`);
    if (custom) return custom.matches('.lirow') ? custom : custom.querySelector('.lirow') || custom;
    if (kind === 'section') {
      return document.querySelector(`.card[data-section="${CSS.escape(id)}"]`);
    }
    return document.querySelector(`.brow[data-widget-row="${CSS.escape(id)}"]`);
  }

  // the line attaches to the card's head, never the whole card: a section's title bar, a widget
  // row's 48px head (its body, when expanded, is under it)
  function headEl(el) {
    // a custom-code row has no separate head: the 48px row is the attach point
    if (el?.matches?.('.lirow')) return el;
    return el?.querySelector(kind === 'section' ? '.card__bar' : '.brow__head') || el;
  }

  function sourceBox(el) {
    return el ? headEl(el).getBoundingClientRect() : null;
  }

  function draw() {
    const el = sourceEl();
    const pop = document.querySelector('.spop');
    const panel = document.querySelector('.ed-panel');
    const head = pop?.querySelector('.spop__head');
    if (!el || !pop || !head) {
      d = '';
      return false;
    }
    const popBox = pop.getBoundingClientRect();
    // not placed yet (it starts off-screen)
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
      const pop = document.querySelector('.spop');
      const panel = document.querySelector('.ed-panel');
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
  class="pcon"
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
  .pcon {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100vh;
    z-index: var(--z-connector);
    pointer-events: none;
    overflow: visible;
  }

  .pcon :global(path) {
    fill: none;
    stroke: var(--pcon-color);
    stroke-width: 2;
    stroke-linecap: butt;
    stroke-linejoin: round;
  }
</style>
