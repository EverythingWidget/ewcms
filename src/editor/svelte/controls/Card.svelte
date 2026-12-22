<script>
  import SoonTag from './SoonTag.svelte';

  let {
    as = 'section',
    title = undefined,
    name = '',
    id = null,
    off = false,
    unsaved = false,
    class: cls = '',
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
    icon = '',
    meta = '',
    go = false,
    soon = false,
    update = false,
    ...rest
  } = $props();

  const uid = $props.id();
  const hasBar = $derived(title !== undefined || !!bar || !!end);
  const isEntry = $derived(!hasBar && !children && !!name);
  const isCard = $derived(!!(onenter || onselect));
  const fa = $derived(icon ? (icon.startsWith('fa-') ? icon : `fa-${icon}`) : '');

  const CONTROLS =
    'a, button, input, select, textarea, label, [contenteditable], [data-widget-item], [role="group"], [role="alertdialog"]';
  const free = (e) => isCard && !danger && !e.target.closest?.(CONTROLS);
  const pick = (e) => free(e) && onselect?.(e);
  const enter = (e) => free(e) && onenter?.();
  const noSelect = (e) => e.detail > 1 && free(e) && e.preventDefault();

  function onEntryKey(e) {
    if (e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    const card = e.currentTarget;
    const list = card.closest('ul, ol, [role="list"]') || card.parentElement;
    if (!list) return;
    const cards = [...list.querySelectorAll('.card--entry')];
    const i = cards.indexOf(card);
    const next = cards[i + (e.key === 'ArrowUp' ? -1 : 1)];
    if (!next) return;
    e.preventDefault();
    next.querySelector('.card__main')?.focus();
  }
</script>

{#if isEntry}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <svelte:element
    this={as}
    class={[
      'card',
      'card--entry',
      off && 'is-off',
      unsaved && 'is-unsaved',
      update && 'is-update',
      soon && 'is-soon',
      danger ? 'is-danger' : selected && 'is-selected',
      cls,
    ]}
    onkeydown={onEntryKey}
  >
    <button type="button" class="card__main" disabled={soon} {onclick} {...rest}>
      {#if fa}
        <span class="card__lead card__lead--icon"
          ><i class="fa-solid {fa}" aria-hidden="true"></i></span
        >
      {/if}
      <span class="card__text">
        <span class="card__name"><span class="card__label">{name}</span></span>
        {#if meta}<span class="card__meta">{meta}</span>{/if}
      </span>
    </button>
    {#if soon || go}
      <div class="card__actions">
        {#if soon}
          <SoonTag />
        {:else if go}
          <span class="card__go" aria-hidden="true"><i class="fa-solid fa-chevron-right"></i></span>
        {/if}
      </div>
    {/if}
  </svelte:element>
{:else}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <svelte:element
    this={as}
    class={[
      'card',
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
{/if}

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

  .card--entry {
    flex-direction: row;
    align-items: stretch;
    gap: 0;
    width: 100%;
    min-width: 0;
    min-height: var(--size-row);
    padding: 0 var(--space-1) 0 0;
    border: 0;
    border-color: transparent;
    background: var(--c-page-card);
    box-shadow: inset 0 0 0 1px transparent;
    color: inherit;

    &:hover:not(.is-soon) {
      box-shadow: inset 0 0 0 1px var(--c-line-hover);
    }

    &.is-selected {
      box-shadow: inset 0 0 0 1px var(--c-line-peek);
    }

    &.is-update {
      box-shadow: inset 0 0 0 1px var(--c-widget-line-hover);

      &:hover {
        box-shadow: inset 0 0 0 1px var(--c-widget-accent);
      }

      .card__lead,
      .card__meta {
        color: var(--c-widget-accent);
      }
    }

    &.is-soon {
      @include soon('.card__lead, .card__name');
    }

    &:focus-within:has(:focus-visible) {
      @include focus-ring;
    }

    &:has(.card__actions) {
      padding-right: var(--space-2);
    }
  }

  .card__main {
    @include row(0);
    flex: 1;
    min-width: 0;
    min-height: var(--size-row);
    padding: 0;
    border: 0;
    border-radius: 0;
    background: none;
    box-shadow: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:focus,
    &:focus-visible {
      outline: none;
      box-shadow: none;
    }
  }

  .card__lead {
    display: grid;
    flex: none;
    place-items: center;
    align-self: stretch;
    width: 36px;
    color: var(--c-text-quiet);
    font-size: var(--fs-2xl);
    line-height: 1;
  }

  .card__text {
    display: grid;
    flex: 1;
    align-self: stretch;
    align-content: center;
    min-width: 0;
    padding: var(--space-1) var(--space-2) var(--space-1) var(--space-1);
    font-size: var(--fs-base);
    line-height: var(--lh-20);
  }

  .card__name {
    @include row(var(--space-2));
    width: fit-content;
    max-width: 100%;
    color: var(--c-text-strong);
    font-weight: var(--fw-medium);
  }

  .card__label {
    @include ellipsis;
    min-width: 0;
  }

  .card__meta {
    @include ellipsis;
    @include muted;
  }

  .card__actions {
    display: flex;
    flex: none;
    align-items: center;
    align-self: stretch;
    gap: var(--space-1);
    margin-left: var(--space-1);
  }

  .card__go {
    display: grid;
    flex: none;
    place-items: center;
    align-self: stretch;
    width: 24px;
    color: var(--c-text-quiet);
    font-size: var(--fs-2xs);
  }
</style>
