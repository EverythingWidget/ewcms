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
  class={['explorer-split', narrow && 'is-narrow', narrow && open && 'is-open']}
  style:--exsplit-cols={columns}
  bind:this={root}
  data-exsplit
  data-narrow={narrow || undefined}
  data-open={(narrow && open) || undefined}
>
  <div class="explorer-split__head explorer-split__head--wide" hidden={narrow} inert={narrow || undefined}>
    {@render head?.()}
  </div>
  <div class="explorer-split__list" data-exsplit-pane="list" inert={(narrow && open) || undefined}>
    <div class="explorer-split__head explorer-split__head--narrow" hidden={!narrow} inert={!narrow || undefined}>
      {@render listHead?.()}
    </div>
    {@render listPane?.()}
  </div>
  <div class="explorer-split__detail" data-exsplit-pane="detail" inert={(narrow && !open) || undefined}>
    <div class="explorer-split__head explorer-split__head--narrow" hidden={!narrow} inert={!narrow || undefined}>
      {@render detailHead?.()}
    </div>
    {@render detailPane?.()}
  </div>
</div>

<style lang="scss">
  .explorer-split {
    display: grid;
    grid-template-columns: var(--exsplit-cols);
    grid-template-rows: auto minmax(0, 1fr);
    min-height: 0;
    height: 100%;
    overflow: hidden;
  }

  .explorer-split__head--wide {
    grid-column: 1 / -1;
    min-width: 0;
  }

  .explorer-split__list,
  .explorer-split__detail {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  .explorer-split__list > :global(:not(.explorer-split__head)),
  .explorer-split__detail > :global(:not(.explorer-split__head)) {
    min-height: 0;
    overflow: auto;
  }

  .explorer-split:not(.is-narrow) .explorer-split__list {
    border-right: 1px solid transparent;
  }

  .explorer-split.is-narrow {
    position: relative;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
  }

  .explorer-split.is-narrow .explorer-split__list,
  .explorer-split.is-narrow .explorer-split__detail {
    grid-column: 1;
    grid-row: 1;
  }

  .explorer-split.is-narrow .explorer-split__detail {
    position: absolute;
    inset: 0;
    z-index: 1;
    background: var(--c-card);
    box-shadow: -12px 0 var(--size-control) var(--c-scrim);
    transform: translateX(100%);
    transition: transform var(--dur-base) var(--ease-out);
  }

  .explorer-split.is-narrow.is-open .explorer-split__detail {
    transform: translateX(0);
  }

  @media (prefers-reduced-motion: reduce) {
    .explorer-split.is-narrow .explorer-split__detail {
      transition: none;
    }
  }
</style>
