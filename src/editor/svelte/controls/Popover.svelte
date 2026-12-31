<script>
  import {
    popoverSide,
    popoverWidth,
    popoverMaxWidth,
    popoverLeft,
    popoverGap,
    popoverTipX,
    TIP_W,
  } from './popover-side.js';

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

  const EDGE = 8;
  let el = $state();
  let inner = $state();
  let pos = $state({ left: 0, top: 0, w: 0, arr: 0, above: false, tip: false, max: null });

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
    const gap = popoverGap({ tip, whole: wholeTrigger });
    const chrome = el.offsetHeight - inner.offsetHeight;
    const full = inner.scrollHeight + chrome;
    const below = a.bottom + gap;
    const roomBelow = box.bottom - EDGE - below;
    const roomAbove = a.top - gap - (box.top + EDGE);
    const { above, h } = popoverSide({ full, roomBelow, roomAbove });
    const top = above ? a.top - gap - h : below;
    const arr = popoverTipX({ anchorCenter: a.left + a.width / 2, left, width: w });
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
    style:--pov-tip="{TIP_W}px"
  >
    <div class="popover__body" bind:this={inner} style:max-height={pos.max ? `${pos.max}px` : null}>
      {@render children?.()}
    </div>
  </div>
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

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

  .popover.has-tip::before,
  .popover.has-tip::after {
    content: '';
    position: absolute;
    z-index: 1;
    box-sizing: content-box;
    width: 0;
    height: 0;
    pointer-events: none;
  }

  .popover.has-tip::before {
    top: calc(var(--pov-tip) / -2 - 1px);
    left: calc(var(--arr) - 1px);
    border-right: calc(var(--pov-tip) / 2 + 1px) solid transparent;
    border-left: calc(var(--pov-tip) / 2 + 1px) solid transparent;
    border-bottom: calc(var(--pov-tip) / 2 + 1px) solid var(--pov-ring);
  }

  .popover.has-tip::after {
    top: calc(var(--pov-tip) / -2);
    left: var(--arr);
    border-right: calc(var(--pov-tip) / 2) solid transparent;
    border-left: calc(var(--pov-tip) / 2) solid transparent;
    border-bottom: calc(var(--pov-tip) / 2 + 1px) solid var(--surface);
  }

  .popover.has-tip.is-above::before {
    top: auto;
    bottom: calc(var(--pov-tip) / -2 - 1px);
    border-bottom: 0;
    border-top: calc(var(--pov-tip) / 2 + 1px) solid var(--pov-ring);
  }

  .popover.has-tip.is-above::after {
    top: auto;
    bottom: calc(var(--pov-tip) / -2);
    border-bottom: 0;
    border-top: calc(var(--pov-tip) / 2 + 1px) solid var(--surface);
  }

  .popover :global(.popover__head) {
    padding: var(--space-1) var(--space-1) 0;
    color: var(--c-text-soft);
    @include micro-caps;
    white-space: nowrap;
  }
</style>
