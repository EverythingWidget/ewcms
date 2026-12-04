<!--
  A list + detail explorer window (Sources, and the same pattern for Media): below 640px (the
  window's own width, lib/explorer-split.js) one pane at a time; the detail slides in from the
  right over the list as an opaque card with a left-edge shadow (no fade, no opacity). At 640px
  and above the list and the detail sit side by side, unchanged. prefers-reduced-motion: no
  slide, the pane is just there or not. The header on a narrow window is per pane, so it slides
  with the detail.
    open       the detail is shown (narrow only; wide always shows both)
    columns    the wide grid (default: the Sources list, minmax(240px, 320px) 1fr)
    narrow     bindable: true when the window is under 640px
    head       the wide window's one header (ExplorerHead)
    listHead   the narrow list's header (Back to the files / the root)
    detailHead the narrow detail's header (Back to the list; slides with the pane)
    listPane, detailPane  the two panes' bodies
-->
<script>
  import { explorerWindowWidth, isExplorerNarrow } from '../lib/explorer-split.js';

  let {
    open = false,
    columns = 'minmax(240px, 320px) 1fr',
    narrow = $bindable(isExplorerNarrow(explorerWindowWidth())),
    head,
    listHead,
    detailHead,
    listPane,
    detailPane,
  } = $props();

  let root = $state();

  $effect(() => {
    const el = root;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => {
      narrow = isExplorerNarrow(e.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  });
</script>

<div
  class={['exsplit', narrow && 'is-narrow', narrow && open && 'is-open']}
  style:--exsplit-cols={columns}
  bind:this={root}
  data-exsplit
  data-narrow={narrow || undefined}
  data-open={(narrow && open) || undefined}
>
  <div class="exsplit__head exsplit__head--wide" hidden={narrow} inert={narrow || undefined}>
    {@render head?.()}
  </div>
  <div class="exsplit__list" data-exsplit-pane="list" inert={(narrow && open) || undefined}>
    <div class="exsplit__head exsplit__head--narrow" hidden={!narrow} inert={!narrow || undefined}>
      {@render listHead?.()}
    </div>
    {@render listPane?.()}
  </div>
  <div class="exsplit__detail" data-exsplit-pane="detail" inert={(narrow && !open) || undefined}>
    <div class="exsplit__head exsplit__head--narrow" hidden={!narrow} inert={!narrow || undefined}>
      {@render detailHead?.()}
    </div>
    {@render detailPane?.()}
  </div>
</div>

<style lang="scss">
  .exsplit {
    display: grid;
    grid-template-columns: var(--exsplit-cols);
    grid-template-rows: auto minmax(0, 1fr);
    min-height: 0;
    height: 100%;
    overflow: hidden;
  }

  .exsplit__head--wide {
    grid-column: 1 / -1;
    min-width: 0;
  }

  .exsplit__list,
  .exsplit__detail {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  // the pane body (the list, the fields) fills and scrolls under its header
  .exsplit__list > :global(:not(.exsplit__head)),
  .exsplit__detail > :global(:not(.exsplit__head)) {
    min-height: 0;
    overflow: auto;
  }

  .exsplit:not(.is-narrow) .exsplit__list {
    border-right: 1px solid var(--c-line);
  }

  .exsplit.is-narrow {
    position: relative;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
  }

  .exsplit.is-narrow .exsplit__list,
  .exsplit.is-narrow .exsplit__detail {
    grid-column: 1;
    grid-row: 1;
  }

  // an opaque card over the list (the surface is the window's, .modal__box); no fade
  .exsplit.is-narrow .exsplit__detail {
    position: absolute;
    inset: 0;
    z-index: 1;
    background: var(--c-card);
    box-shadow: -12px 0 32px var(--c-scrim);
    transform: translateX(100%);
    transition: transform var(--dur-base) var(--ease-out);
  }

  .exsplit.is-narrow.is-open .exsplit__detail {
    transform: translateX(0);
  }

  @media (prefers-reduced-motion: reduce) {
    .exsplit.is-narrow .exsplit__detail {
      transition: none;
    }
  }
</style>
