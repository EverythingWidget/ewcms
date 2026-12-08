<!--
  The editor's button. Five looks:
    variant   'default' (filled, uppercase)
              | 'primary' (the main action, light)
              | 'danger' (red: Delete, Discard)
              | 'ghost' (no fill at rest, normal text color --c-text; hover --field-hover
                and white text; 32px, 8px radius. Labelled or icon-only)
              | 'link' (an inline underlined text link, as written: a hint, a source file name)
    icon      Font Awesome name without the prefix, e.g. 'trash'
    label     the visible text when there are no children. An icon and no visible text
              (no children, no label) is automatically a square, in any look: 32×32
              (--size-control), or the label row's height (--btn-height: --size-label, 24px)
              when it sits in a field's label. No size prop. Its accessible name is
              aria-label (or title).
    wide      full width, separate from the look. A wide menu row (role="menuitem") is
              left-aligned.
  Also disabled, type ('button'), title, onclick; anything else (aria-*, data-*, class,
  attachments) goes on the element. Hover / press change color and fill; nothing moves.
  Hover is on the button itself, so a button in a group still lights up.
-->
<script>
  let {
    variant = 'default',
    icon = '',
    label = '',
    wide = false,
    disabled = false,
    type = 'button',
    title,
    onclick,
    children,
    role,
    class: className = '',
    'aria-label': ariaLabel,
    ...rest
  } = $props();

  // an icon and no visible text: a 32×32 square, whichever look
  const solo = $derived(!!icon && !children && !label);
  const classes = $derived([
    'btn',
    variant !== 'default' && `btn--${variant}`,
    solo && 'btn--solo',
    wide && 'btn--wide',
    wide && role === 'menuitem' && 'btn--start',
    className,
  ]);
  const tip = $derived(title ?? (solo ? ariaLabel : undefined));
</script>

{#snippet content()}
  {#if icon}<i class="fa-solid fa-{icon}" aria-hidden="true"></i>{/if}
  {#if !solo}{#if children}{@render children()}{:else}{label}{/if}{/if}
{/snippet}

<button
  {type}
  class={classes}
  {disabled}
  {role}
  aria-label={ariaLabel}
  title={tip}
  {onclick}
  {...rest}>{@render content()}</button
>

<style lang="scss">
  @use '../styles/mixins' as *;

  .btn {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--space-2);
    box-sizing: border-box;
    height: var(--btn-height, var(--size-control));
    padding: var(--space-2) var(--space-4);
    border: 0;
    border-radius: var(--radius-md);
    cursor: pointer;
    color: var(--c-text);
    background: var(--field-bg);
    box-shadow:
      inset 0 1px 0 var(--white-a08),
      inset 0 0 0 1px var(--white-a04);
    font-size: var(--fs-sm);
    line-height: 16px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    font-weight: 500;
    white-space: nowrap;
    text-decoration: none;
    transition:
      background var(--dur-fast),
      color var(--dur-fast),
      box-shadow var(--dur-fast);

    &:hover:not(:disabled, [aria-disabled]) {
      background: var(--field-hover);
    }

    &:active:not(:disabled, [aria-disabled]) {
      background: var(--selected-bg);
      color: var(--selected-fg);
      box-shadow:
        0 0 0 1px var(--white-a40),
        0 0 8px var(--white-a40),
        0 0 14px color-mix(in srgb, var(--selected-bg) 55%, transparent);
    }

    &:disabled,
    &[aria-disabled] {
      opacity: var(--o-disabled);
      cursor: default;
    }
  }

  .btn--primary {
    color: var(--c-on-light);
    background: var(--c-text);
    box-shadow: none;

    &:hover:not(:disabled, [aria-disabled]) {
      background: var(--c-text-strong);
    }

    &:active:not(:disabled, [aria-disabled]) {
      background: var(--c-text-strong);
      color: var(--c-on-light);
      box-shadow:
        0 0 0 1px var(--white-a40),
        0 0 8px var(--white-a40),
        0 0 14px color-mix(in srgb, var(--selected-bg) 55%, transparent);
    }
  }

  .btn--danger {
    color: var(--c-on-danger);
    background: var(--c-danger);
    box-shadow: none;

    &:hover:not(:disabled, [aria-disabled]) {
      background: var(--c-danger-hover);
    }

    &:active:not(:disabled, [aria-disabled]) {
      background: var(--c-danger-hover);
      color: var(--c-on-danger);
      box-shadow:
        0 0 0 1px var(--white-a40),
        0 0 8px var(--white-a40),
        0 0 14px color-mix(in srgb, var(--selected-bg) 55%, transparent);
    }
  }

  // icon and no visible text: 32×32, in any look (the look keeps its fill)
  .btn--solo {
    width: var(--btn-height, var(--size-control));
    padding: 0;
  }

  // a filled icon-only button keeps the larger icon (15px)
  .btn:not(.btn--ghost, .btn--link).btn--solo {
    font-size: var(--fs-lg);
  }

  // full width, any look. A wide menu row is left-aligned.
  .btn--wide {
    width: 100%;
  }

  // no fill at rest, normal text color; hover a grey fill and white text. 32px, 8px radius.
  .btn--ghost {
    padding: 0 var(--space-4);
    border-radius: var(--radius-md);
    background: none;
    box-shadow: none;
    color: var(--c-text);
    font-family: inherit;
    font-size: var(--fs-base);
    font-weight: 500;
    letter-spacing: 0;
    text-transform: none;

    &:hover:not(:disabled, [aria-disabled]),
    &:active:not(:disabled, [aria-disabled]) {
      background: var(--field-hover);
      color: var(--text-strong);
      box-shadow: none;
    }

    // a toggle, or a menu trigger while its menu is open: the hover fill
    &.is-on,
    &.is-open,
    &[aria-pressed='true'],
    &[aria-expanded='true'] {
      background: var(--field-hover);
      color: var(--text-strong);
      box-shadow: none;
    }
  }

  .btn--ghost.btn--solo {
    width: var(--btn-height, var(--size-control));
    padding: 0;
  }

  .btn--start {
    justify-content: flex-start;
    padding-inline: var(--space-2);
  }

  // an inline underlined text link (a hint, Customize timing, a source file name)
  .btn--link {
    // in a label row, --btn-height is --size-label (24px); elsewhere an inline text line
    height: var(--btn-height, auto);
    padding: 0;
    border-radius: 0;
    background: none;
    box-shadow: none;
    color: var(--c-text-muted);
    font: inherit;
    font-size: inherit;
    font-weight: inherit;
    letter-spacing: 0;
    line-height: 16px;
    text-transform: none;
    text-decoration: underline;
    text-decoration-color: var(--c-text-faint);
    text-underline-offset: 3px;
    white-space: normal;

    &:hover:not(:disabled, [aria-disabled]),
    &:active:not(:disabled, [aria-disabled]) {
      background: none;
      color: var(--c-text);
      box-shadow: none;
    }
  }

  // last: the focus ring wins over every look's shadow
  .btn:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
</style>
