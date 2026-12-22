<script>
  import { tick } from 'svelte';
  import Button from './Button.svelte';
  import SoonTag from './SoonTag.svelte';

  let {
    tone = 'area',
    icon = '',
    lead = '',
    name,
    meta = '',
    go = false,
    selected = false,
    unsaved = false,
    soon = false,
    update = false,
    active = false,
    grip = false,
    ongrab = null,
    onmove = null,
    index = 0,
    length = 0,
    lifted = false,
    drop = '',
    dragY = null,
    onedit = null,
    onremove = null,
    editLabel = '',
    removeLabel = '',
    role = undefined,
    as = 'div',
    item = {},
    ...rest
  } = $props();

  const menu = $derived(tone === 'menu');
  // in a menu the focused control is the menu item, so screen readers announce it as one
  const menuRole = $derived(menu ? role : undefined);

  const fa = $derived(icon ? (icon.startsWith('fa-') ? icon : `fa-${icon}`) : '');
  const dropClass = $derived(
    drop === 'before' || drop === 'is-drop-before'
      ? 'is-drop-before'
      : drop === 'after' || drop === 'is-drop-after'
        ? 'is-drop-after'
        : '',
  );
  const trailing = $derived(!!onedit || !!onremove || (!!go && !soon) || !!soon);

  function listRoot(row) {
    const named = row.closest('ul, ol, [role="list"]');
    if (named) return named;
    const p = row.parentElement;
    return p;
  }

  function controlOf(el) {
    if (el.closest?.('.list-item-card__grip')) return '.list-item-card__grip';
    const actions = el.closest?.('.list-item-card__actions');
    if (actions) {
      const btns = [...actions.querySelectorAll('.button')];
      const i = btns.findIndex((b) => b === el || b.contains(el));
      return i >= 0 ? { actions: i } : '.list-item-card__main';
    }
    return '.list-item-card__main';
  }

  function focusControl(row, which) {
    if (which && typeof which === 'object' && 'actions' in which) {
      const btns = row.querySelectorAll('.list-item-card__actions .button');
      return (btns[which.actions] || row.querySelector('.list-item-card__main'))?.focus();
    }
    return (row.querySelector(which) || row.querySelector('.list-item-card__main'))?.focus();
  }

  async function onKey(e) {
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      if (!grip || !onmove) return;
      if (!e.target.closest?.('.list-item-card__grip')) return;
      e.preventDefault();
      e.stopPropagation();
      const to = index + (e.key === 'ArrowUp' ? -1 : 1);
      if (to < 0 || to >= length) return;
      onmove(index, to);
      const row = e.currentTarget; // null once the event is done, so keep it before the await
      await tick();
      listRoot(row)?.querySelector(`[data-lirow="${to}"] .list-item-card__grip`)?.focus();
      return;
    }
    if (menu) return;
    if (e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    const row = e.currentTarget;
    const list = listRoot(row);
    if (!list) return;
    const rows = [...list.querySelectorAll('.list-item-card')];
    const i = rows.indexOf(row);
    const next = rows[i + (e.key === 'ArrowUp' ? -1 : 1)];
    if (!next) return;
    e.preventDefault();
    focusControl(next, controlOf(e.target));
  }
</script>

<svelte:element
  this={as}
  {...item}
  class={[
    'list-item-card',
    tone === 'dialog' && 'list-item-card--dialog',
    selected && 'is-selected',
    active && 'is-active',
    update && 'is-update',
    unsaved && 'is-unsaved',
    soon && 'is-soon-row',
    lifted && 'is-lifted',
    menu && 'list-item-card--menu',
    dropClass,
  ]}
  style:translate={dragY != null ? `0 ${dragY}px` : null}
  data-lirow={grip ? index : undefined}
  role={menu ? undefined : role}
  onkeydown={onKey}
>
  {#if unsaved}<span class="list-item-card__dot" aria-hidden="true"></span>{/if}

  {#if grip}
    <button
      type="button"
      class="list-item-card__grip"
      aria-label="Move: {name} (drag, or Alt+↑/↓)"
      title="Drag to reorder (or Alt+↑/↓)"
      onpointerdown={(e) => ongrab?.(e)}
      ><i class="fa-solid fa-grip-vertical" aria-hidden="true"></i></button
    >
  {/if}

  <button type="button" class="list-item-card__main" disabled={soon} role={menuRole} {...rest}>
    {#if fa}
      <span class="list-item-card__lead list-item-card__lead--icon"
        ><i class="fa-solid {fa}" aria-hidden="true"></i></span
      >
    {:else if !menu || lead}
      <span class="list-item-card__lead">{lead}</span>
    {/if}
    <span class="list-item-card__text">
      <span class="list-item-card__name"
        >{#if !grip}<span class="list-item-card__label">{name}</span>{:else}{name}{/if}</span
      >
      {#if meta}<span class="list-item-card__meta">{meta}</span>{/if}
    </span>
  </button>

  {#if trailing}
    <div class="list-item-card__actions">
      {#if onedit}
        <Button
          variant="ghost"
          icon="pen-to-square"
          aria-label={editLabel || `Edit ${name}`}
          onclick={onedit}
        />
      {/if}
      {#if onremove}
        <Button
          variant="ghost"
          icon="xmark"
          aria-label={removeLabel || `Remove: ${name}`}
          onclick={onremove}
        />
      {/if}
      {#if soon}
        <SoonTag />
      {:else if go}
        <span class="list-item-card__go" aria-hidden="true"
          ><i class="fa-solid fa-chevron-right"></i></span
        >
      {/if}
    </div>
  {/if}
</svelte:element>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .list-item-card {
    position: relative;
    display: flex;
    align-items: stretch;
    width: 100%;
    min-width: 0;
    min-height: var(--size-row);
    padding: 0 var(--space-1) 0 0;
    border-radius: var(--radius-lg);
    background: var(--c-page-card);
    box-shadow: inset 0 0 0 1px transparent;
    color: inherit;

    &:hover:not(.is-soon-row) {
      box-shadow: inset 0 0 0 1px var(--c-line-hover);
    }

    &.is-selected {
      box-shadow: inset 0 0 0 1px var(--c-line-peek);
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

    &.is-update {
      box-shadow: inset 0 0 0 1px var(--c-widget-line-hover);

      &:hover {
        box-shadow: inset 0 0 0 1px var(--c-widget-accent);
      }

      .list-item-card__lead,
      .list-item-card__meta {
        color: var(--c-widget-accent);
      }
    }

    &.is-soon-row {
      @include soon-row('.list-item-card__lead, .list-item-card__name');
    }

    &.is-lifted {
      z-index: 2;
      background: var(--c-card);
      box-shadow:
        0 0 0 1px var(--c-accent),
        0 12px 28px -12px var(--c-scrim);
    }

    @include drop-line(var(--space-1), 3);

    &:focus-within:has(:focus-visible) {
      @include focus-ring;
    }

    &:has(.list-item-card__grip) {
      padding-left: var(--space-1);
    }

    &:has(.list-item-card__actions) {
      padding-right: var(--space-2);
    }
  }

  .list-item-card__actions {
    display: flex;
    flex: none;
    align-items: center;
    align-self: stretch;
    gap: var(--space-1);
    margin-left: var(--space-1);
  }

  .list-item-card__grip {
    display: grid;
    flex: none;
    place-items: center;
    align-self: stretch;
    width: 24px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--c-text-faint);
    cursor: grab;
    touch-action: none;

    &:hover {
      color: var(--c-text);
    }
  }

  .list-item-card__main {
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
  }

  .list-item-card__main:focus,
  .list-item-card__main:focus-visible,
  .list-item-card__grip:focus,
  .list-item-card__grip:focus-visible,
  .list-item-card :global(.button:focus),
  .list-item-card :global(.button:focus-visible) {
    outline: none;
    box-shadow: none;
  }

  .list-item-card__lead {
    display: grid;
    flex: none;
    place-items: center;
    align-self: stretch;
    width: 36px;
    color: var(--c-text-quiet);
    font-size: var(--fs-2xl);
    line-height: 1;
  }

  .list-item-card__text {
    display: grid;
    flex: 1;
    align-self: stretch;
    align-content: center;
    min-width: 0;
    padding: var(--space-1) var(--space-2) var(--space-1) var(--space-1);
    font-size: var(--fs-base);
    line-height: var(--lh-20);
  }

  .list-item-card__name {
    @include ellipsis;
    color: var(--c-text-strong);
    font-weight: var(--fw-medium);
  }

  .list-item-card__meta {
    @include ellipsis;
    @include muted;
  }

  .list-item-card__go {
    display: grid;
    flex: none;
    place-items: center;
    align-self: stretch;
    width: 24px;
    color: var(--c-text-quiet);
    font-size: var(--fs-2xs);
  }

  .list-item-card :global(.button) {
    align-self: center;
    flex: none;
  }

  .list-item-card {
    @include row-actions('.list-item-card__actions > :global(.button)');
  }

  .list-item-card__dot {
    @include unsaved-dot;
    position: absolute;
    top: calc(50% - var(--size-unsaved) / 2);
    left: calc((var(--space-3) - var(--size-unsaved)) / 2);
    pointer-events: none;
    z-index: 2;
  }

  .list-item-card:not(:has(.list-item-card__grip)) > .list-item-card__dot {
    display: none;
  }

  .list-item-card:not(:has(.list-item-card__grip)) .list-item-card__name {
    @include row(var(--space-2));
    width: fit-content;
    max-width: 100%;
  }

  .list-item-card__label {
    @include ellipsis;
    min-width: 0;
  }

  .list-item-card:has(.list-item-card__grip) .list-item-card__dot {
    left: calc(var(--space-1) + 24px + (var(--space-2) - var(--size-unsaved)) / 2);
  }

  .list-item-card--dialog {
    min-height: 0;
    padding: 0;
    background: none;
    box-shadow: none;

    &:hover:not(.is-selected, .is-lifted, .is-soon-row) {
      background: var(--c-lirow-hover);
      box-shadow: none;
    }

    &.is-selected {
      background: var(--c-lirow-sel);
      box-shadow: none;
    }

    &:has(.list-item-card__grip) {
      padding-left: var(--space-1);
    }

    &:has(.list-item-card__actions) {
      padding-right: var(--space-2);
    }

    .list-item-card__main {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: var(--space-1) var(--space-3);
      min-height: 36px;
      padding: var(--space-2) var(--space-3);
      line-height: var(--lh-16);
      background: none;
      box-shadow: none;
      color: var(--c-text);
    }

    &:has(.list-item-card__grip) .list-item-card__main {
      padding-left: var(--space-2);
    }

    &:has(.list-item-card__actions) .list-item-card__main {
      padding-right: var(--space-1);
    }

    .list-item-card__lead {
      grid-row: 1 / 3;
      width: auto;
      font-size: var(--fs-xs);
    }

    .list-item-card__lead--icon {
      font-size: var(--fs-md);
    }

    .list-item-card__text {
      display: contents;
    }

    .list-item-card__name,
    .list-item-card__meta {
      grid-column: 2;
      font-size: inherit;
      font-weight: inherit;
      line-height: var(--lh-16);
      color: inherit;
    }

    .list-item-card__name {
      color: var(--c-text);
    }

    .list-item-card__meta {
      @include muted;
    }
  }

  .list-item-card--menu {
    min-height: 0;
    padding: 0;
    border-radius: var(--radius-md);
    background: none;
    box-shadow: none;
    color: var(--c-text);

    &:hover:not(.is-soon-row) {
      background: var(--field-hover);
      box-shadow: none;
      color: var(--c-text-strong);
    }

    .list-item-card__main {
      @include row(var(--space-2));
      box-sizing: border-box;
      height: var(--size-control);
      min-height: 0;
      padding: 0 var(--space-2);
      border-radius: var(--radius-md);
      color: inherit;
      font-family: inherit;
      font-size: var(--fs-base);
      font-weight: var(--fw-medium);
      line-height: var(--lh-16);
    }

    .list-item-card__text {
      @include row(var(--space-2));
      padding: 0;
      font-size: inherit;
      line-height: inherit;
    }

    .list-item-card__name {
      color: inherit;
      font-weight: inherit;
    }

    .list-item-card__meta {
      font-size: var(--fs-xs);
    }

    .list-item-card__actions {
      position: absolute;
      top: 0;
      right: var(--space-2);
      bottom: 0;
      margin-left: 0;
      pointer-events: none;
    }

    .list-item-card__go {
      width: auto;
      font-size: var(--fs-xs);
    }
  }
</style>
