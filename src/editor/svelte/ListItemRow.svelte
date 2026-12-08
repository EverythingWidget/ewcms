<!--
  A click-to-open row: an icon or a number, the name, a meta line, and a chevron when it
  opens a panel or jumps to a place (go). One component for the areas list, Theme, Header /
  Footer (tone area) and for a window (tone modal: Sources, Media, the item picker, Preview).
  Inside the visible box, sibling buttons (never a button inside a button):
    [grip] [main click: icon + name/meta] [edit] [remove] [› last]
  The › is only when go is on and the row is not coming soon (SoonTag takes its place).
    tone      'area' (default) | 'modal'
    icon      a Font Awesome solid name, with or without the fa- prefix
    lead      a number or short label when there is no icon
    name, meta
    go        the › (this row opens something)
    selected, unsaved, soon, update, active
    grip      a listDrag handle; ongrab, onmove, index, length, lifted, drop, dragY
    onedit, onremove, editLabel, removeLabel
  Other props (onclick, ondblclick, title, data-*, aria-*) go on the main <button>.
  Alt+↑/↓ moves the row only when the grip has focus (rows without a grip are not
  reorderable). Plain ↑/↓ moves focus between sibling rows. Drag by the grip is the
  caller's listDrag, as before.
-->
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
    ...rest
  } = $props();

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
    if (el.closest?.('.lirow__grip')) return '.lirow__grip';
    const actions = el.closest?.('.lirow__actions');
    if (actions) {
      const btns = [...actions.querySelectorAll('.btn')];
      const i = btns.findIndex((b) => b === el || b.contains(el));
      return i >= 0 ? { actions: i } : '.lirow__main';
    }
    return '.lirow__main';
  }

  function focusControl(row, which) {
    if (which && typeof which === 'object' && 'actions' in which) {
      const btns = row.querySelectorAll('.lirow__actions .btn');
      return (btns[which.actions] || row.querySelector('.lirow__main'))?.focus();
    }
    return (row.querySelector(which) || row.querySelector('.lirow__main'))?.focus();
  }

  async function onKey(e) {
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      if (!grip || !onmove) return;
      if (!e.target.closest?.('.lirow__grip')) return;
      e.preventDefault();
      e.stopPropagation(); // a list in an item: only the innermost moves
      const to = index + (e.key === 'ArrowUp' ? -1 : 1);
      if (to < 0 || to >= length) return;
      onmove(index, to);
      await tick();
      listRoot(e.currentTarget)?.querySelector(`[data-lirow="${to}"] .lirow__grip`)?.focus();
      return;
    }
    if (e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    const row = e.currentTarget;
    const list = listRoot(row);
    if (!list) return;
    const rows = [...list.querySelectorAll('.lirow')];
    const i = rows.indexOf(row);
    const next = rows[i + (e.key === 'ArrowUp' ? -1 : 1)];
    if (!next) return;
    e.preventDefault();
    focusControl(next, controlOf(e.target));
  }
</script>

<div
  class={[
    'lirow',
    tone === 'modal' && 'lirow--modal',
    selected && 'is-sel',
    active && 'is-active',
    update && 'is-update',
    unsaved && 'is-unsaved',
    soon && 'is-soon-row',
    lifted && 'is-lifted',
    dropClass,
  ]}
  style:translate={dragY != null ? `0 ${dragY}px` : null}
  data-lirow={grip ? index : undefined}
  {role}
  onkeydown={onKey}
>
  {#if unsaved}<span class="lirow__dot" aria-hidden="true"></span>{/if}

  {#if grip}
    <button
      type="button"
      class="lirow__grip"
      aria-label="Move: {name} (drag, or Alt+↑/↓)"
      title="Drag to reorder (or Alt+↑/↓)"
      onpointerdown={(e) => ongrab?.(e)}
      ><i class="fa-solid fa-grip-vertical" aria-hidden="true"></i></button
    >
  {/if}

  <button type="button" class="lirow__main" disabled={soon} {...rest}>
    {#if fa}
      <span class="lirow__lead lirow__lead--icon"
        ><i class="fa-solid {fa}" aria-hidden="true"></i></span
      >
    {:else}
      <span class="lirow__lead">{lead}</span>
    {/if}
    <span class="lirow__text">
      <span class="lirow__name">{#if !grip}<span class="lirow__label">{name}</span>{:else}{name}{/if}</span>
      {#if meta}<span class="lirow__meta">{meta}</span>{/if}
    </span>
  </button>

  {#if trailing}
    <div class="lirow__actions">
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
        <span class="lirow__go" aria-hidden="true"
          ><i class="fa-solid fa-chevron-right"></i></span
        >
      {/if}
    </div>
  {/if}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  // The visible box. Fill, radius, hover, selected, update/active lines,
  // lifted and drop markers all live here so grip / edit / remove sit inside.
  .lirow {
    position: relative;
    display: flex;
    align-items: stretch;
    width: 100%;
    min-width: 0;
    min-height: 48px;
    padding: 0 var(--space-1) 0 0;
    border-radius: var(--radius-lg);
    background: var(--c-page-card);
    box-shadow: inset 0 0 0 1px transparent;
    color: inherit;

    &:hover:not(.is-soon-row) {
      box-shadow: inset 0 0 0 1px var(--c-line-hover);
    }

    &.is-sel {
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

      .lirow__lead,
      .lirow__meta {
        color: var(--c-widget-accent);
      }
    }

    &.is-soon-row {
      @include soon-row('.lirow__lead, .lirow__name');
    }

    &.is-lifted {
      z-index: 2;
      background: var(--c-card);
      box-shadow:
        0 0 0 1px var(--c-accent),
        0 12px 28px -12px var(--c-scrim);
    }

    &.is-drop-before::before,
    &.is-drop-after::after {
      content: '';
      position: absolute;
      inset-inline: 0;
      border-top: 2px solid var(--c-accent);
      z-index: 3;
    }

    &.is-drop-before::before {
      top: calc(var(--space-1) / -2);
    }

    &.is-drop-after::after {
      bottom: calc(var(--space-1) / -2);
    }

    // Keyboard focus on any inner button rings the whole box.
    &:focus-within:has(:focus-visible) {
      @include focus-ring;
    }

    // Grip sits in the left padding (4px), 24px column, flush to the main click.
    &:has(.lirow__grip) {
      padding-left: var(--space-1);
    }

    // Trailing buttons: 4px gap from the main click and between them, 8px right padding.
    // No gap on the wrapper itself — that would also sit between the grip and the main click.
    &:has(.lirow__actions) {
      padding-right: var(--space-2);
    }
  }

  .lirow__actions {
    display: flex;
    flex: none;
    align-items: center;
    align-self: stretch;
    gap: var(--space-1);
    margin-left: var(--space-1);
  }

  .lirow__grip {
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

  // Transparent: it fills the remaining width. No fill, no radius, no hover wash of its own.
  // padding 0: a UA 1px on a button was making the area row 50px (min-height 48).
  .lirow__main {
    @include row(0);
    flex: 1;
    min-width: 0;
    min-height: 48px;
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

  // The whole box already carries the ring; no second ring on an inner button.
  .lirow__main:focus,
  .lirow__main:focus-visible,
  .lirow__grip:focus,
  .lirow__grip:focus-visible,
  .lirow :global(.btn:focus),
  .lirow :global(.btn:focus-visible) {
    outline: none;
    box-shadow: none;
  }

  .lirow__lead {
    display: grid;
    flex: none;
    place-items: center;
    align-self: stretch;
    width: 36px;
    color: var(--c-text-muted);
    font-size: var(--fs-2xl);
    line-height: 1;
  }

  .lirow__text {
    display: grid;
    flex: 1;
    align-self: stretch;
    align-content: center;
    min-width: 0;
    padding: var(--space-1) var(--space-2) var(--space-1) var(--space-1);
    font-size: var(--fs-base);
    line-height: 20px;
  }

  .lirow__name {
    @include ellipsis;
    color: var(--c-text-strong);
    font-weight: 500;
  }

  .lirow__meta {
    @include ellipsis;
    @include muted;
  }

  .lirow__go {
    display: grid;
    flex: none;
    place-items: center;
    align-self: stretch;
    width: 24px;
    color: var(--c-text-muted);
    font-size: var(--fs-2xs);
  }

  // Small icon buttons are 32×32; centre them in the 36 / 48 / 52 row.
  .lirow :global(.btn) {
    align-self: center;
    flex: none;
  }

  .lirow {
    @include row-actions('.lirow__actions > :global(.btn)');
  }

  // Unsaved: yellow 6px dot. With a grip: in the left padding (a real element, so
  // drop markers can keep ::before / ::after). Without a grip: the shared Field /
  // pane / card-title reserved slot — ::after on the name in editor.scss, the name
  // a row only as wide as the title (fit-content), so the dot sits after the words,
  // not at the far right before the chevron, and the title does not jump.
  .lirow__dot {
    @include unsaved-dot;
    position: absolute;
    top: calc(50% - var(--size-unsaved) / 2);
    left: calc((var(--space-3) - var(--size-unsaved)) / 2);
    pointer-events: none;
    z-index: 2;
  }

  .lirow:not(:has(.lirow__grip)) > .lirow__dot {
    display: none;
  }

  .lirow:not(:has(.lirow__grip)) .lirow__name {
    @include row(var(--space-2));
    width: fit-content;
    max-width: 100%;
  }

  .lirow__label {
    @include ellipsis;
    min-width: 0;
  }

  // With a grip, keep the dot at the start of the main click (as today's Sources item).
  .lirow:has(.lirow__grip) .lirow__dot {
    left: calc(var(--space-1) + 24px + (var(--space-2) - var(--size-unsaved)) / 2);
  }

  // modal: no fill, 16px lines; selected and hover wash cover the whole wrapper.
  .lirow--modal {
    min-height: 0;
    padding: 0;
    background: none;
    box-shadow: none;

    &:hover:not(.is-sel, .is-lifted, .is-soon-row) {
      background: var(--c-lirow-hover);
      box-shadow: none;
    }

    &.is-sel {
      background: var(--c-lirow-sel);
      box-shadow: none;
    }

    &:has(.lirow__grip) {
      padding-left: var(--space-1);
    }

    &:has(.lirow__actions) {
      padding-right: var(--space-2);
    }

    .lirow__main {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      gap: var(--space-1) var(--space-3);
      min-height: 36px;
      padding: var(--space-2) var(--space-3);
      line-height: 16px;
      background: none;
      box-shadow: none;
      color: var(--c-text);
    }

    // A little less left padding on the main click when the grip already sits in the box.
    &:has(.lirow__grip) .lirow__main {
      padding-left: var(--space-2);
    }

    // Right padding of the main click yields to the trailing 8px box padding + 4px gap.
    &:has(.lirow__actions) .lirow__main {
      padding-right: var(--space-1);
    }

    .lirow__lead {
      grid-row: 1 / 3;
      width: auto;
      font-size: var(--fs-xs);
    }

    .lirow__lead--icon {
      font-size: var(--fs-md);
    }

    .lirow__text {
      display: contents;
    }

    .lirow__name,
    .lirow__meta {
      grid-column: 2;
      font-size: inherit;
      font-weight: inherit;
      line-height: 16px;
      color: inherit;
    }

    .lirow__name {
      color: var(--c-text);
    }

    .lirow__meta {
      @include muted;
    }
  }
</style>
