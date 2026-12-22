<script>
  let {
    el = 'li',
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

<svelte:element
  this={el}
  class={[
    'page-card',
    compact && 'is-compact',
    active && 'is-active',
    sel && 'is-selected',
    lifted && 'is-lifted',
    off && 'is-off',
    drop,
  ]}
  {...rest}
>
  {#if lead === 'grip'}
    <button
      type="button"
      class="page-card__lead page-card__grip"
      tabindex="-1"
      aria-label={leadLabel}
      title={leadTitle}><i class="fa-solid fa-grip-vertical" aria-hidden="true"></i></button
    >
  {:else if lead === 'pin'}
    <span class="page-card__lead page-card__pin" title={leadTitle}
      ><i class="fa-solid fa-lock" aria-hidden="true"></i></span
    >
  {/if}
  <button
    type="button"
    class="page-card__open"
    title={openTitle}
    onclick={onopen}
    ondblclick={ondblopen}
  >
    <span class="page-card__title">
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
    <span class={['page-card__path', pathMuted && 'is-muted']}>{path}</span>
  </button>
  {@render children?.()}
</svelte:element>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .page-card {
    @include row(0);
    position: relative;
    min-height: var(--size-row);
    padding-right: var(--space-1);
    border-radius: var(--radius-lg);
    background: var(--c-page-card);
    box-shadow: inset 0 0 0 1px transparent;
    @include drop-line(var(--space-1));

    > :global(.button),
    > .page-card__grip {
      flex: none;
    }

    > .page-card__grip {
      color: var(--c-text-faint);
    }

    @include row-actions('> :global(.button)');

    &:is(:hover, :focus-within) {
      box-shadow: inset 0 0 0 1px var(--c-line-hover);
    }

    &.is-active {
      background: color-mix(
        in srgb,
        var(--c-page-accent) 9%,
        color-mix(in srgb, var(--c-text) 14%, var(--c-page-card))
      );
      --row-actions-bg: color-mix(
        in srgb,
        var(--c-page-accent) 9%,
        color-mix(in srgb, var(--c-text) 14%, var(--c-page-card))
      );
    }

    &.is-selected {
      box-shadow: inset 0 0 0 1px var(--c-line-peek);
    }

    &:is(:hover, :focus-within, .is-selected, .is-lifted) > .page-card__grip {
      color: var(--c-text-quiet);
    }
  }

  .page-card.is-lifted {
    z-index: 2;
    background: var(--c-card-peek);
    box-shadow:
      inset 0 0 0 1px var(--c-line-peek),
      0 18px 40px -12px var(--c-scrim);
  }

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
  }

  .page-card__grip {
    cursor: grab;
    touch-action: none;

    &:focus-visible {
      @include focus-ring;
    }
  }

  .page-card__pin {
    color: var(--c-text-faint);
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
  }

  .page-card.is-off {
    .page-card__title,
    .page-card__path,
    .page-card__pin {
      @include muted;
    }
  }

  .page-card:not(:has(.page-card__lead)) .page-card__open {
    padding-left: var(--space-3);
  }

  .page-card.is-compact {
    min-height: var(--size-control);
    border-radius: var(--radius-md);

    .page-card__lead {
      border-radius: var(--radius-md) 0 0 var(--radius-md);
    }

    .page-card__open {
      line-height: var(--lh-12);
    }

    .page-card__title {
      font-size: var(--fs-sm);
    }

    .page-card__path,
    .page-card__path.is-muted {
      font-size: var(--fs-xs);
    }
  }
</style>
