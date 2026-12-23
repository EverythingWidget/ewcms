<script>
  import Card from '../controls/Card.svelte';

  let {
    title,
    path = '',
    pathMuted = false,
    openTitle = undefined,
    onopen = undefined,
    ondblopen = undefined,
    lead = null,
    leadLabel = undefined,
    leadTitle = undefined,
    unsaved = false,
    home = false,
    active = false,
    sel = false,
    lifted = false,
    off = false,
    compact = false,
    drop = '',
    before = undefined,
    after = undefined,
    children = undefined,
    ...rest
  } = $props();
</script>

<Card
  as="div"
  variant="page"
  tone="page"
  {off}
  selected={sel}
  class={['page-card', compact && 'is-compact', active && 'is-active', lifted && 'is-lifted', drop]}
  {...rest}
>
  {#if lead === 'grip'}
    <button
      type="button"
      class={['page-card__lead page-card__grip', compact && 'is-compact']}
      tabindex="-1"
      aria-label={leadLabel}
      title={leadTitle}><i class="fa-solid fa-grip-vertical" aria-hidden="true"></i></button
    >
  {:else if lead === 'pin'}
    <span
      class={['page-card__lead page-card__pin', compact && 'is-compact', off && 'is-off']}
      title={leadTitle}><i class="fa-solid fa-lock" aria-hidden="true"></i></span
    >
  {/if}
  <button
    type="button"
    class={['page-card__open', compact && 'is-compact', !lead && 'is-flush']}
    title={openTitle}
    onclick={onopen}
    ondblclick={ondblopen}
  >
    <span class={['page-card__title', compact && 'is-compact', off && 'is-off']}>
      {@render before?.()}
      <span>{title}</span>
      {#if home}<i
          class="fa-solid fa-house page-card__home"
          role="img"
          title="The home page"
          aria-label="The home page"
        ></i>{/if}
      {@render after?.()}
      {#if unsaved}
        <i class="page-card__dot" role="img" title="Unsaved changes" aria-label="Unsaved changes"
        ></i>
      {/if}
    </span>
    <span
      class={['page-card__path', pathMuted && 'is-muted', compact && 'is-compact', off && 'is-off']}
      >{path}</span
    >
  </button>
  {@render children?.()}
</Card>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .page-card__lead {
    display: grid;
    flex: none;
    place-items: center;
    align-self: stretch;
    width: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-lg) 0 0 var(--radius-lg);
    background: none;
    color: var(--c-text-quiet);
    font-size: var(--fs-sm);

    &.is-compact {
      border-radius: var(--radius-md) 0 0 var(--radius-md);
    }
  }

  .page-card__grip {
    flex: none;
    color: var(--card-page-grip, var(--c-text-faint));
    cursor: grab;
    touch-action: none;

    &:focus-visible {
      @include focus-ring;
    }
  }

  .page-card__pin {
    color: var(--c-text-faint);

    &.is-off {
      @include muted;
    }
  }

  .page-card__open {
    display: grid;
    flex: 1;
    align-self: stretch;
    align-content: center;
    min-width: 0;
    padding: var(--space-1) var(--space-2) var(--space-1) var(--space-1);
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--c-text);
    font: inherit;
    font-size: var(--fs-base);
    line-height: var(--lh-20);
    text-align: left;
    cursor: pointer;

    &.is-flush {
      padding-left: var(--space-3);
    }

    &.is-compact {
      line-height: var(--lh-12);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .page-card__title {
    @include row(var(--space-2));
    min-width: 0;

    > span:first-of-type {
      @include ellipsis;
    }

    :global(i) {
      flex: none;
      color: var(--c-text-quiet);
      font-size: var(--fs-sm);
    }

    .page-card__home {
      color: var(--c-page-accent);
      font-size: var(--fs-xs);
    }

    &.is-compact {
      font-size: var(--fs-sm);
    }

    &.is-off {
      @include muted;
    }
  }

  .page-card__dot {
    @include unsaved-dot;
  }

  .page-card__path {
    @include ellipsis;
    color: var(--c-page-accent);

    &.is-muted {
      @include muted;
      font-size: var(--fs-base);
    }

    &.is-compact,
    &.is-compact.is-muted {
      font-size: var(--fs-xs);
    }

    &.is-off {
      @include muted;
    }
  }
</style>
