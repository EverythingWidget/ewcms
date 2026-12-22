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
  {off}
  selected={sel}
  class={[
    'page-card',
    compact && 'is-compact',
    active && 'is-active',
    lifted && 'is-lifted',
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
</Card>

<style lang="scss">
  @use '../../styles/mixins' as *;

  :global {
    .page-card.page-card {
      @include row(0);
      flex-direction: row;
      min-height: var(--size-row);
      padding: 0 var(--space-1) 0 0;
      border: 0;
      border-color: transparent;
      border-radius: var(--radius-lg);
      background: var(--c-page-card);
      box-shadow: inset 0 0 0 1px transparent;
      @include drop-line(var(--space-1));
      @include item-actions('> :global(.button)');

      > :global(.button) {
        flex: none;
      }

      &:is(:hover, :focus-within) {
        box-shadow: inset 0 0 0 1px var(--c-line-hover);
      }

      &.is-active {
        background: color-mix(
          in srgb,
          var(--c-page-accent) 9%,
          color-mix(in srgb, var(--c-text) 14%, var(--c-page-card))
        );
        --item-actions-bg: color-mix(
          in srgb,
          var(--c-page-accent) 9%,
          color-mix(in srgb, var(--c-text) 14%, var(--c-page-card))
        );
      }

      &.is-selected {
        box-shadow: inset 0 0 0 1px var(--c-line-peek);
      }

      &.is-lifted {
        z-index: 2;
        background: var(--c-card-peek);
        box-shadow:
          inset 0 0 0 1px var(--c-line-peek),
          0 18px 40px -12px var(--c-scrim);
      }

      &.is-compact {
        min-height: var(--size-control);
        border-radius: var(--radius-md);
      }
    }
  }

  :global(.card.page-card) > .page-card__grip {
    flex: none;
    color: var(--c-text-faint);
  }

  :global(.card.page-card:is(:hover, :focus-within, .is-selected, .is-lifted)) > .page-card__grip {
    color: var(--c-text-quiet);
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

  :global(.card.page-card.is-off) {
    .page-card__title,
    .page-card__path,
    .page-card__pin {
      @include muted;
    }
  }

  :global(.card.page-card:not(:has(.page-card__lead))) .page-card__open {
    padding-left: var(--space-3);
  }

  :global(.card.page-card.is-compact) {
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
