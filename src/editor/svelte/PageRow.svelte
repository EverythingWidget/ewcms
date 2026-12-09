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
    'prow',
    compact && 'is-compact',
    active && 'is-active',
    sel && 'is-sel',
    lifted && 'is-lifted',
    off && 'is-off',
    drop,
  ]}
  {...rest}
>
  {#if lead === 'grip'}
    <button
      type="button"
      class="prow__lead prow__grip"
      tabindex="-1"
      aria-label={leadLabel}
      title={leadTitle}><i class="fa-solid fa-grip-vertical" aria-hidden="true"></i></button
    >
  {:else if lead === 'pin'}
    <span class="prow__lead prow__pin" title={leadTitle}
      ><i class="fa-solid fa-lock" aria-hidden="true"></i></span
    >
  {/if}
  <button
    type="button"
    class="prow__open"
    title={openTitle}
    onclick={onopen}
    ondblclick={ondblopen}
  >
    <span class="prow__title">
      {@render before?.()}
      <span>{title}</span>
      {#if home}<i
          class="fa-solid fa-house prow__home"
          role="img"
          title="The home page"
          aria-label="The home page"
        ></i>{/if}
      {@render after?.()}
      {#if unsaved}
        <i class="prow__dot" role="img" title="Unsaved changes" aria-label="Unsaved changes"></i>
      {/if}
    </span>
    <span class={['prow__path', pathMuted && 'is-muted']}>{path}</span>
  </button>
  {@render children?.()}
</svelte:element>

<style lang="scss">
  @use '../styles/mixins' as *;

  .prow {
    @include row(0);
    position: relative;
    min-height: 48px;
    padding-right: var(--space-1);
    border-radius: var(--radius-lg);
    background: var(--c-page-card);
    box-shadow: inset 0 0 0 1px transparent;
    @include drop-line(var(--space-1));

    > :global(.btn),
    > .prow__grip {
      flex: none;
    }

    > .prow__grip {
      color: var(--c-text-faint);
    }

    @include row-actions('> :global(.btn)');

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

    &.is-sel {
      box-shadow: inset 0 0 0 1px var(--c-line-peek);
    }

    &:is(:hover, :focus-within, .is-sel, .is-lifted) > .prow__grip {
      color: var(--c-text-muted);
    }
  }

  .prow.is-lifted {
    z-index: 2;
    background: var(--c-card-peek);
    box-shadow:
      inset 0 0 0 1px var(--c-line-peek),
      0 18px 40px -12px var(--c-scrim);
  }

  .prow__lead {
    display: grid;
    flex: none;
    place-items: center;
    align-self: stretch;
    width: 28px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-lg) 0 0 var(--radius-lg);
    background: none;
    color: var(--c-text-muted);
    font-size: var(--fs-sm);
  }

  .prow__grip {
    cursor: grab;
    touch-action: none;

    &:focus-visible {
      @include focus-ring;
    }
  }

  .prow__pin {
    color: var(--c-text-faint);
  }

  .prow__open {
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
    line-height: 20px;
    text-align: left;
    cursor: pointer;

    &:focus-visible {
      @include focus-ring;
    }
  }

  .prow__title {
    @include row(var(--space-2));
    min-width: 0;

    > span:first-of-type {
      @include ellipsis;
    }

    :global(i) {
      flex: none;
      color: var(--c-text-muted);
      font-size: var(--fs-sm);
    }

    .prow__home {
      color: var(--c-page-accent);
      font-size: var(--fs-xs);
    }
  }

  .prow__dot {
    @include unsaved-dot;
  }

  .prow__path {
    @include ellipsis;
    color: var(--c-page-accent);

    &.is-muted {
      @include muted;
      font-size: var(--fs-base);
    }
  }

  .prow.is-off {
    .prow__title,
    .prow__path,
    .prow__pin {
      @include muted;
    }
  }

  .prow:not(:has(.prow__lead)) .prow__open {
    padding-left: var(--space-3);
  }

  .prow.is-compact {
    min-height: var(--size-control);
    border-radius: var(--radius-md);

    .prow__lead {
      border-radius: var(--radius-md) 0 0 var(--radius-md);
    }

    .prow__open {
      line-height: var(--space-3);
    }

    .prow__title {
      font-size: var(--fs-sm);
    }

    .prow__path,
    .prow__path.is-muted {
      font-size: var(--fs-xs);
    }
  }
</style>
