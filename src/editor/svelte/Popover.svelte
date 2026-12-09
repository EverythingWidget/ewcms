<!--
  The editor's shared floating popover (the Aspect ratios, a Position's grid): portalled to the
  page's top level (document.body), position fixed, so a popup's overflow never clips it.
  Centred on its trigger (anchor) 4px below it, kept 8px inside the editor panel (.ed-panel) when
  its trigger is in it, on every side, and inside the popup (the anchor's [role="dialog"]) left
  and right (it may hang below the popup); always inside the window left and right. Below the
  trigger when it fits there, else above; neither fits: on the side with more room, fully on
  that side (it never covers its trigger), its content scrolling inside it (up to what the side
  has, at least 160px: on a screen too small for it, it then runs past the window's edge rather
  than over the trigger). Closes (onclose) on a click outside it and its
  trigger, and on Esc; follows its trigger on scroll and resize.
  width: px (190 by default), 'anchor' (the trigger's width, at least min: 190 by default),
  or 'fit' (at least the trigger, as wide as the content, at most the pane minus 16px).
  align: 'start' | 'center' (default) | 'end' — then clamped 8px inside the pane
  (the panel, the dialog it is in, or the window).
  role: 'dialog' (the default) or 'menu' (the section toolbar's ⋯).
  tone: 'default' (the usual surface) or 'info' (InfoHelp's slate: --c-help-note fill,
  --c-help-note-ring, the tip follows those tokens).
  ignore: other elements that count as its trigger (a second button that opens it): a press on
  one is not a click outside, so its own toggle works.
  tip: a tip (about 8 x 4.5px, the popover's surface and ring, no seam) pointing at the
  trigger's centre; the body then sits just under the trigger's icon (a single Font Awesome
  <i>, else the trigger itself: a swatch has none, a Position button's decorative dots are
  not its one icon), or just over it when it opens above. On by default; tip={false} opts
  out (the old 4px gap, no tip). The tip is never dropped: the popover always sits fully above or
  below the trigger, so it always points at it.
  wholeTrigger: with a tip, sit under (over) the whole trigger even when it has an icon, so the
  popup starts below all of it (a wide button whose icon is in its middle: the Aspect button).
-->
<script>
  import {
    popoverSide,
    popoverWidth,
    popoverMaxWidth,
    popoverLeft,
    popoverTarget,
  } from '../lib/popover-side.js';

  let {
    open = false,
    anchor,
    width = 190,
    min = 190,
    align = 'center',
    tone = 'default',
    onclose,
    ignore = [],
    label = '',
    role = 'dialog',
    class: cls = '',
    tip = true,
    wholeTrigger = false,
    children,
  } = $props();

  const GAP = 4;
  const EDGE = 8;
  const TIP = 4; // the tip's height over the body's edge (a 6px square turned 45°: ~4.5px)
  let el = $state();
  let inner = $state();
  let pos = $state({ left: 0, top: 0, w: 0, arr: 0, above: false, tip: false, max: null });

  // to the top level: no ancestor's overflow or transform reaches it
  function portal(node) {
    document.body.appendChild(node);
    return { destroy: () => node.remove() };
  }

  function place() {
    if (!anchor || !el || !inner) return;
    const a = anchor.getBoundingClientRect();
    // the bounds: the window, the panel (all sides), the popup it is in (left and right)
    const box = { left: 0, right: innerWidth, top: 0, bottom: innerHeight };
    const panel = anchor.closest('.ed-panel')?.getBoundingClientRect();
    const popup = anchor.closest('[role="dialog"]')?.getBoundingClientRect();
    for (const r of [panel, popup].filter(Boolean)) {
      box.left = Math.max(box.left, r.left);
      box.right = Math.min(box.right, r.right);
    }
    if (panel) {
      box.top = Math.max(box.top, panel.top);
      box.bottom = Math.min(box.bottom, panel.bottom);
    }
    box.width = box.right - box.left;
    const maxW = popoverMaxWidth(box, EDGE);
    let contentW = 0;
    if (width === 'fit') {
      el.style.width = 'max-content';
      el.style.minWidth = `${a.width}px`;
      el.style.maxWidth = `${maxW}px`;
      contentW = Math.ceil(el.scrollWidth);
    }
    const w = popoverWidth({ width, min, triggerW: a.width, contentW, maxW });
    const left = popoverLeft({
      align,
      triggerLeft: a.left,
      triggerW: a.width,
      w,
      box,
      edge: EDGE,
    });
    // with a tip: just under (over) the trigger's icon when it has one of its own
    // (a single Font Awesome <i>); else the trigger (a swatch has none; a Position
    // button's 3×3 dots and caret are not its one icon). The tip still centres on
    // the trigger.
    const icons = tip ? [...anchor.querySelectorAll('i')] : [];
    const fa = icons.filter((n) => /(?:^|\s)fa-/.test(n.className));
    const r = tip
      ? popoverTarget({
          trigger: a,
          icon: icons.length === 1 && fa.length === 1 ? fa[0].getBoundingClientRect() : null,
          whole: wholeTrigger,
        })
      : a;
    const gap = tip ? 1 + TIP : GAP;
    // the side: below when it fits there, else above when it fits, else the one with more room;
    // fully on that side whatever it then does to the window's edge (never over the trigger, so
    // the tip always points at it). The body is the content's height, or less when its side has
    // less room: the content then scrolls inside it (.pov__body; the tip sits outside that).
    const chrome = el.offsetHeight - inner.offsetHeight; // its padding
    const full = inner.scrollHeight + chrome;
    const below = r.bottom + gap;
    const roomBelow = box.bottom - EDGE - below;
    const roomAbove = r.top - gap - (box.top + EDGE);
    const { above, h } = popoverSide({ full, roomBelow, roomAbove });
    const top = above ? r.top - gap - h : below;
    // the tip's left edge: centred on the trigger (the tip is 6px wide), kept off the corners
    const arr = Math.min(Math.max(a.left + a.width / 2 - left - 3, 6), w - 12);
    pos = {
      left: Math.round(left),
      top: Math.round(top),
      w,
      arr: Math.round(arr),
      above,
      tip: !!tip,
      max: h < full ? Math.floor(h - chrome) : null,
    };
  }

  $effect(() => {
    if (!open) return;
    place();
    const redo = requestAnimationFrame(() => place());
    const away = (e) => {
      const inside = [el, anchor, ...ignore].some((n) => n?.contains(e.target));
      if (!inside) onclose?.();
    };
    const esc = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault(); // the popup's own Esc (it closes) waits
      e.stopPropagation();
      onclose?.();
      anchor?.focus?.();
    };
    const follow = () => place();
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', esc, true);
    addEventListener('scroll', follow, true);
    addEventListener('resize', follow);
    return () => {
      cancelAnimationFrame(redo);
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', esc, true);
      removeEventListener('scroll', follow, true);
      removeEventListener('resize', follow);
    };
  });
</script>

{#if open}
  <div
    use:portal
    bind:this={el}
    class={['pov', tone === 'info' && 'tone-info', pos.tip && 'has-tip', pos.tip && pos.above && 'is-above', cls]}
    {role}
    aria-label={label || undefined}
    style:left="{pos.left}px"
    style:top="{pos.top}px"
    style:width="{pos.w}px"
    style:--arr={pos.tip ? `${pos.arr}px` : null}
  >
    <div class="pov__body" bind:this={inner} style:max-height={pos.max ? `${pos.max}px` : null}>
      {@render children?.()}
    </div>
  </div>
{/if}

<style lang="scss">
  @use '../styles/mixins' as *;

  // a surface (its controls' role colors: _mixins.scss surface(); quiet text at 38%) on
  // --c-surface: a #262626 ring, a deep shadow
  .pov {
    @include surface(var(--c-surface), $quiet: 38%);
    display: flex;
    position: fixed;
    z-index: var(--z-popover);
    flex-direction: column;
    box-sizing: border-box;
    padding: var(--space-2);
    border-radius: var(--radius-md);
    --pov-ring: var(--c-popover-ring);
    background: var(--surface);
    box-shadow:
      0 0 0 1px var(--pov-ring),
      0 12px 32px var(--c-popover-shadow);
    color: var(--c-text);

    // InfoHelp's slate: the fill and ring tokens, the tip follows --pov-ring / --surface
    &.tone-info {
      @include surface(var(--c-help-note), $quiet: 38%);
      --pov-ring: var(--c-help-note-ring);
      background: var(--surface);
    }
  }

  // its content: a column with gaps; scrolls inside the popover (not the popover itself: that
  // would clip the tip) when its side of the trigger has less room than it needs
  .pov__body {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  // the tip (tip): a 6px square turned 45° on the top edge (the bottom one when above), on the
  // popover's surface with its ring on the two outer sides; ::after covers the body's ring
  // under it, so tip and body are one shape, no seam (the tip's sizes are the mock's, off the
  // 4px grid on purpose: an 8×4.5 tip)
  /* stylelint-disable local/grid-4px */
  .pov.has-tip::before {
    content: '';
    position: absolute;
    z-index: 1;
    top: -3px;
    left: var(--arr);
    width: 6px;
    height: 6px;
    border-radius: var(--radius-xs) 0 0;
    background: inherit;
    box-shadow: -1px -1px 0 0 var(--pov-ring);
    transform: rotate(45deg);
    pointer-events: none;
  }

  .pov.has-tip::after {
    content: '';
    position: absolute;
    z-index: 1;
    top: -1px;
    left: calc(var(--arr) - 2px);
    width: 10px;
    height: 3px;
    background: var(--surface);
    pointer-events: none;
  }

  .pov.has-tip.is-above::before {
    top: auto;
    bottom: -3px;
    box-shadow: 1px 1px 0 0 var(--pov-ring);
    border-radius: 0 0 var(--radius-xs);
  }

  .pov.has-tip.is-above::after {
    top: auto;
    bottom: -1px;
  }
  /* stylelint-enable local/grid-4px */

  // its heading (RATIO (WIDTH:HEIGHT), POSITION)
  .pov :global(.pov__head) {
    padding: var(--space-1) var(--space-1) 0;
    color: var(--c-text-soft);
    font-size: var(--fs-2xs);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    white-space: nowrap;
  }
</style>
