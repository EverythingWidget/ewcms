<script>
  let {
    as = 'section',
    title = undefined,
    name = '',
    id = null,
    off = false,
    unsaved = false,
    class: cls = '',
    variant = '',
    tone = '',
    bar = undefined,
    children = undefined,
    stack = false,
    danger = false,
    over = undefined,
    onenter = null,
    onselect = null,
    selected = false,
    toggle = null,
    expanded = false,
    controls = null,
    onbar = null,
    end = undefined,
    onclick = null,
    ondblclick = null,
    onmousedown = null,
    ...rest
  } = $props();

  const uid = $props.id();
  const hasBar = $derived(title !== undefined || !!bar || !!end);
  const isCard = $derived(!!(onenter || onselect));
  const fill = $derived(tone || (variant === 'widget' || variant === 'page' ? variant : ''));

  const CONTROLS =
    'a, button, input, select, textarea, label, [contenteditable], [data-widget-item], [role="group"], [role="alertdialog"]';
  const free = (e) => isCard && !danger && !e.target.closest?.(CONTROLS);
  const pick = (e) => free(e) && onselect?.(e);
  const enter = (e) => free(e) && onenter?.();
  const noSelect = (e) => e.detail > 1 && free(e) && e.preventDefault();
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<svelte:element
  this={as}
  class={[
    'card',
    variant && `card--${variant}`,
    fill && `card--tone-${fill}`,
    off && 'is-off',
    unsaved && 'is-unsaved',
    stack && 'card--stack',
    danger ? 'is-danger' : selected && 'is-selected',
    cls,
  ]}
  data-section={id}
  aria-labelledby={hasBar ? `${uid}-head` : undefined}
  data-card={isCard ? '' : undefined}
  onclick={isCard ? pick : onclick}
  ondblclick={isCard ? enter : ondblclick}
  onmousedown={isCard ? noSelect : onmousedown}
  {...rest}
>
  {#if hasBar}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="card__bar" onclick={onbar}>
      {#if toggle}
        <button
          type="button"
          id="{uid}-head"
          class="card__head"
          aria-expanded={expanded}
          aria-controls={controls}
          onclick={toggle}
        >
          <span class="card__title">{title}</span>
          {#if name}<strong>{name}</strong>{/if}
        </button>
      {:else}
        <span id="{uid}-head" class="card__head">
          <span class="card__title">{title}</span>
          {#if name}<strong>{name}</strong>{/if}
        </span>
      {/if}
      {@render bar?.()}
      {@render end?.()}
    </div>
  {/if}
  {@render children?.()}
  {@render over?.()}
</svelte:element>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .card {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: 0 var(--space-2) var(--space-3);
    position: relative;
    border: 1px solid transparent;
    @include surface(var(--c-card), $quiet: 45%);
    background: var(--c-card);
    border-radius: var(--radius-lg);

    &.is-danger {
      border-color: var(--c-danger);
    }

    &::after {
      content: '';
      position: absolute;
      inset: -1px;
      z-index: 2;
      pointer-events: none;
      border: 1px solid transparent;
      border-color: inherit;
      border-radius: inherit;
    }
  }

  .card__bar {
    display: flex;
    margin: 0 calc(-1 * var(--space-2));
    padding: var(--space-3) var(--space-2) 0;
    align-items: flex-start;
    gap: var(--space-1);
    @include heading-caps;
    line-height: var(--lh-20);
    color: var(--c-text-dim);
    background: inherit;
    border-start-start-radius: var(--radius-lg);
    border-start-end-radius: var(--radius-lg);

    > :global(*) {
      flex: none;
    }
  }

  .card__head {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    font: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
    text-align: left;
    color: inherit;
    cursor: default;

    strong {
      font-weight: var(--fw-regular);
      color: var(--c-brand);
    }
  }

  button.card__head {
    cursor: pointer;

    &:hover {
      color: var(--c-text-strong);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .card--stack > .card__bar {
    flex-wrap: wrap;
    row-gap: var(--space-2);

    > .card__head {
      flex: 1 0 100%;
    }
  }

  .card__title::after {
    @include unsaved-dot;
    content: '';
    display: inline-block;
    margin: 0 0 1px var(--space-2);
    vertical-align: middle;
    visibility: hidden;
  }

  .card.is-unsaved > .card__bar .card__title::after {
    visibility: visible;
  }

  .card.is-off {
    .card__head {
      color: var(--c-text-quiet);
    }

    &:has(> .card__bar):not([data-card]) > :not(.card__bar) {
      opacity: var(--o-dim);
    }
  }

  .card--tone-widget,
  .card--widget {
    @include surface(var(--c-widget-card), $quiet: 45%);
    background: var(--c-widget-card);
  }

  .card--tone-page,
  .card--page {
    background: var(--c-page-card);
  }

  .card--widget {
    flex-flow: row wrap;
    align-items: center;
    gap: 0;
    column-gap: var(--space-1);
    min-width: 0;
    padding: 0;
    border: 0;
    border-color: transparent;
    border-radius: var(--radius-md);
    --card-widget-open: var(--c-text);
    --card-widget-name: var(--c-widget-accent);
    --card-widget-grip: grab;
    @include item-actions(':global(.widget-card__play)');

    &:hover,
    &.is-hot {
      box-shadow: inset 0 0 0 1px var(--c-widget-line-hover);
    }

    &.is-open {
      box-shadow: inset 0 0 0 2px var(--c-widget-accent);
    }

    &.is-blocked {
      opacity: var(--o-disabled);
      cursor: not-allowed;

      * {
        cursor: not-allowed;
      }
    }

    &.is-lifted {
      --card-widget-grip: grabbing;
      box-shadow:
        inset 0 0 0 1px var(--c-widget-line-hover),
        0 12px 28px -12px var(--c-scrim);
    }

    &.is-off {
      --card-widget-open: var(--c-text-faint);
      --card-widget-name: var(--c-text-faint);
    }
  }

  .card--page {
    @include row(0);
    flex-direction: row;
    min-height: var(--size-row);
    padding: 0 var(--space-1) 0 0;
    border: 0;
    border-color: transparent;
    border-radius: var(--radius-lg);
    box-shadow: inset 0 0 0 1px transparent;
    --card-page-grip: var(--c-text-faint);
    @include drop-line(var(--space-1));
    @include item-actions('> :global(.button)');

    > :global(.button) {
      flex: none;
    }

    &:is(:hover, :focus-within) {
      box-shadow: inset 0 0 0 1px var(--c-line-hover);
    }

    &:is(:hover, :focus-within, .is-selected, .is-lifted) {
      --card-page-grip: var(--c-text-quiet);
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

  .card--section {
    gap: var(--space-2);
    padding-inline: var(--space-3);

    > .card__bar {
      align-items: center;
      min-height: var(--size-row);
      margin-inline: calc(-1 * var(--space-3));
      padding: 0 var(--space-3);
    }

    .card__title {
      @include ellipsis;
    }
  }

  .card--section[data-section^='sec-'] > .card__bar {
    text-transform: none;
  }

  .card--collapsible {
    gap: 0;

    > .card__bar,
    &.is-toggle {
      cursor: pointer;
    }

    .card__head:hover ~ :global(.collapsible__caret) {
      color: var(--c-text-strong);
    }
  }
</style>
