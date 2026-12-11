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
  const TIP = 4;
  let el = $state();
  let inner = $state();
  let pos = $state({ left: 0, top: 0, w: 0, arr: 0, above: false, tip: false, max: null });

  // to the top level: no ancestor's overflow or transform reaches it. Inside a dialog <dialog>
  // (the top layer, above the body) it goes into that dialog, else the dialog covers it (#61)
  function portal(node) {
    (anchor?.closest?.('dialog[open]') || document.body).appendChild(node);
    return { destroy: () => node.remove() };
  }

  function place() {
    if (!anchor || !el || !inner) return;
    const a = anchor.getBoundingClientRect();
    const box = { left: 0, right: innerWidth, top: 0, bottom: innerHeight };
    const panel = anchor.closest('.app__panel')?.getBoundingClientRect();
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
    const chrome = el.offsetHeight - inner.offsetHeight;
    const full = inner.scrollHeight + chrome;
    const below = r.bottom + gap;
    const roomBelow = box.bottom - EDGE - below;
    const roomAbove = r.top - gap - (box.top + EDGE);
    const { above, h } = popoverSide({ full, roomBelow, roomAbove });
    const top = above ? r.top - gap - h : below;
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
      e.preventDefault();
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
    class={['popover', tone === 'info' && 'tone-info', pos.tip && 'has-tip', pos.tip && pos.above && 'is-above', cls]}
    {role}
    aria-label={label || undefined}
    style:left="{pos.left}px"
    style:top="{pos.top}px"
    style:width="{pos.w}px"
    style:--arr={pos.tip ? `${pos.arr}px` : null}
  >
    <div class="popover__body" bind:this={inner} style:max-height={pos.max ? `${pos.max}px` : null}>
      {@render children?.()}
    </div>
  </div>
{/if}

<style lang="scss">
  @use '../styles/mixins' as *;

  .popover {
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
      0 12px var(--size-control) var(--c-popover-shadow);
    color: var(--c-text);

    &.tone-info {
      @include surface(var(--c-help-note), $quiet: 38%);
      --pov-ring: var(--c-help-note-ring);
      background: var(--surface);
    }
  }

  .popover__body {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  /* stylelint-disable local/grid-4px */
  .popover.has-tip::before {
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

  .popover.has-tip::after {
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

  .popover.has-tip.is-above::before {
    top: auto;
    bottom: -3px;
    box-shadow: 1px 1px 0 0 var(--pov-ring);
    border-radius: 0 0 var(--radius-xs);
  }

  .popover.has-tip.is-above::after {
    top: auto;
    bottom: -1px;
  }
  /* stylelint-enable local/grid-4px */

  .popover :global(.popover__head) {
    padding: var(--space-1) var(--space-1) 0;
    color: var(--c-text-soft);
    @include micro-caps;
    white-space: nowrap;
  }
</style>
