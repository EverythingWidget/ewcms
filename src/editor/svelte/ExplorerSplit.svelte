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
