<script>
  let {
    title,
    name = '',
    id = null,
    off = false,
    unsaved = false,
    class: cls = '',
    bar,
    children,
    foot,
    stack = false,
    danger = false,
    over,
    onenter = null,
    onselect = null,
    selected = false,
    toggle = null,
    expanded = false,
    inert = false,
    body = $bindable(),
    onbar = null,
    end,
    onclick = null,
    ondblclick = null,
    onmousedown = null,
  } = $props();

  const uid = $props.id();
  const isCard = $derived(!!(onenter || onselect));

  const CONTROLS =
    'a, button, input, select, textarea, label, [contenteditable], [data-row], [role="group"], [role="alertdialog"]';
  const free = (e) => isCard && !danger && !e.target.closest?.(CONTROLS);
  const pick = (e) => free(e) && onselect?.(e);
  const enter = (e) => free(e) && onenter?.();
  const noSelect = (e) => e.detail > 1 && free(e) && e.preventDefault();
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->

<section
  class={[
    'card',
    off && 'is-off',
    unsaved && 'is-unsaved',
    stack && 'card--stack',
    danger ? 'is-danger' : selected && 'is-selected',
    cls,
  ]}
  data-section={id}
  aria-labelledby="{uid}-head"
  data-card={isCard ? '' : undefined}
  onclick={isCard ? pick : onclick}
  ondblclick={isCard ? enter : ondblclick}
  onmousedown={isCard ? noSelect : onmousedown}
>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="card__bar" onclick={onbar}>
    {#if toggle}
      <button
        type="button"
        id="{uid}-head"
        class="card__head"
        aria-expanded={expanded}
        aria-controls="{uid}-body"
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
  <div class="card__body" id="{uid}-body" {inert} bind:this={body}>
    <div class="card__clip">
      <div class="card__inner">
        {@render children?.()}
      </div>
      {#if foot}<div class="card__foot">{@render foot()}</div>{/if}
    </div>
  </div>
  {@render over?.()}
</section>

<style lang="scss">
  @use '../styles/mixins' as *;

  .card {
    display: flex;
    flex-direction: column;
    padding: 0 0 var(--space-3);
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
    padding: var(--space-3) var(--space-2) 0;
    align-items: flex-start;
    gap: var(--space-1);
    font-size: var(--fs-base);
    line-height: 20px;
    font-weight: 500;
    letter-spacing: 0.1em;
    text-transform: uppercase;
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
      font-weight: 400;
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

  .card__clip {
    min-height: 0;
    overflow: hidden;
  }

  .card__inner {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-2) 0;
  }

  .card__foot {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin-top: var(--space-4);
    padding: var(--space-3) var(--space-2) 0;
  }

  .card__inner:empty {
    display: none;
  }

  .card__inner:empty + .card__foot {
    margin-top: 0;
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
      color: var(--c-text-muted);
    }

    &:not([data-card]) .card__body {
      opacity: var(--o-dim);
    }
  }
</style>
