<!--
  The editor's button: a filled control after the footer's Save / Publish, or an icon button.
    variant   'default' | 'primary' (the main action, light) | 'danger' (red: Delete, Discard)
              | 'file' (a file name as written, e.g. people.json: not uppercase, 24px)
              | 'toolbar' (the preview widget toolbar: 32px, no fill, hover --c-control-hover,
                no uppercase; iconOnly is a 32×32 square; aria-pressed / is-on is an inset ring)
              | 'option' (a menu row: full width, min 32px, no fill, hover --c-control-hover;
                pass role="menuitem" when it is one)
              | 'ghost' (a 32×32 bare icon with a hover fill: SettingsPopup Locate / Close)
              | 'text' (a label with an icon, no fill, uppercase, hover colour only: Back;
                size="tiny" is the 24px muted "+ Add widget" on a template toolbar)
              | 'dashed' (a full-width dashed add: SectionsList "Add section")
              | 'subtle' (a full-width 32px filled add: an empty section's "Add widget")
              | 'link' (an inline underlined text link: a hint, Customize timing)
    size      'default' (40px; icon only 32px) | 'small' (32px; icon only also 32×32)
              | 'tiny' (24px, with variant="text")
    icon      Font Awesome name without the prefix, e.g. 'trash'
    iconOnly  just the icon, a utility (Grid, the phone view, undo / redo, close): no fill or
              shadow at rest, quiet colour; with aria-pressed it is a toggle, --c-accent while
              on, still no fill. label is its aria-label and title. toolbar / ghost keep their
              own look (a toolbar icon has a hover fill; ghost too)
    square    a 32×32 icon-only square that keeps the default button's fill and inset ring
              (as Save): hover --field-hover, the same light pressed glow. label is its
              aria-label and title, like iconOnly. iconOnly itself stays bare
    label     the text when there are no children
  Also disabled, type ('button'), title, onclick; anything else (aria-*, data-*, class,
  attachments) goes on the element. Hover / press change colour and fill; nothing moves.
  Hover is on the button itself, so a button in a group still lights up.
-->
<script>
  let {
    variant = 'default',
    size = 'default',
    icon = '',
    iconOnly = false,
    square = false,
    label = '',
    disabled = false,
    type = 'button',
    title,
    onclick,
    children,
    class: className = '',
    ...rest
  } = $props();

  // bare utility icon (no fill) only on the default / primary / danger / file looks
  const bareIcon = $derived(
    iconOnly && !square && !['toolbar', 'option', 'ghost', 'text', 'link', 'dashed', 'subtle'].includes(variant),
  );
  const classes = $derived([
    'btn',
    size === 'small' && 'btn--small',
    size === 'tiny' && 'btn--tiny',
    variant !== 'default' && `btn--${variant}`,
    bareIcon && 'btn--icon',
    iconOnly && variant === 'toolbar' && 'btn--toolbar-icon',
    square && 'btn--square',
    className,
  ]);
  const name = $derived(iconOnly || square ? label : undefined);
</script>

{#snippet content()}
  {#if icon}<i class="fa-solid fa-{icon}" aria-hidden="true"></i>{/if}
  {#if !iconOnly && !square}{#if children}{@render children()}{:else}{label}{/if}{/if}
{/snippet}

<button
  {type}
  class={classes}
  {disabled}
  aria-label={name}
  title={title ?? name}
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
    padding: var(--space-3) 20px;
    border: 0;
    border-radius: var(--radius-md);
    cursor: pointer;
    color: var(--c-text);
    background: var(--field-bg);
    box-shadow:
      inset 0 1px 0 var(--white-a08),
      inset 0 0 0 1px var(--white-a04);
    font-size: var(--fs-sm);
    line-height: 16px; // 12 + 16 + 12 = 40px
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

  .btn--small {
    height: 32px;
    padding: var(--space-2) var(--space-4); // 32px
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

  // a file name: as written, 24px
  .btn--file {
    padding: var(--space-1) var(--space-3);
    letter-spacing: 0;
    text-transform: none;
  }

  // just the icon: a 32×32 square, no fill; a toggle (aria-pressed) is the accent while on
  .btn--icon {
    width: 32px;
    height: var(--size-control);
    padding: 0;
    font-size: var(--fs-lg);
    color: var(--text-quiet);
    background: none;
    box-shadow: none;

    &:hover:not(:disabled, [aria-disabled]) {
      color: var(--text-strong);
      background: none;
      box-shadow: none;
    }

    // light icon + the default button's whitish glow; no solid fill (nothing moves)
    &:active:not(:disabled, [aria-disabled]) {
      color: var(--selected-bg);
      background: none;
      box-shadow:
        0 0 0 1px var(--white-a40),
        0 0 8px var(--white-a40),
        0 0 14px color-mix(in srgb, var(--selected-bg) 55%, transparent);
    }

    // a toggle stays the accent while on, still no fill
    &[aria-pressed='true'],
    &[aria-pressed='true']:hover:not(:disabled, [aria-disabled]),
    &[aria-pressed='true']:active:not(:disabled, [aria-disabled]) {
      color: var(--c-accent);
      background: none;
      box-shadow: none;
    }
  }

  .btn--icon.btn--small {
    width: 32px;
    height: 32px;
  }

  // 32×32 icon-only square: keeps the default fill and inset ring (hover / pressed as .btn)
  .btn--square {
    width: 32px;
    height: var(--size-control);
    padding: 0;
    font-size: var(--fs-lg);
  }

  // the preview widget toolbar: 32px, no fill, the editor's font, hover a quiet fill
  .btn--toolbar {
    display: flex;
    height: 32px;
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    background: none;
    box-shadow: none;
    color: inherit;
    font: inherit;
    font-size: var(--fs-base);
    font-weight: inherit;
    letter-spacing: 0;
    line-height: inherit;
    text-transform: none;

    &:hover:not(:disabled, [aria-disabled]) {
      background: var(--c-control-hover);
      box-shadow: none;
    }

    &:active:not(:disabled, [aria-disabled]) {
      background: var(--c-control-hover);
      color: inherit;
      box-shadow: none;
    }

    &:disabled,
    &[aria-disabled] {
      opacity: 1;
      color: var(--c-text-faint);
      cursor: default;
    }

    // a toggle, or a menu trigger while its menu is open
    &.is-on,
    &.is-open,
    &[aria-pressed='true'],
    &[aria-expanded='true'] {
      background: var(--c-control-hover);
    }

    &.is-on,
    &[aria-pressed='true'] {
      color: var(--c-text-strong);
      box-shadow: inset 0 0 0 1px var(--c-line);
    }

    &.is-on:hover:not(:disabled, [aria-disabled]),
    &[aria-pressed='true']:hover:not(:disabled, [aria-disabled]),
    &.is-on:active:not(:disabled, [aria-disabled]),
    &[aria-pressed='true']:active:not(:disabled, [aria-disabled]) {
      background: var(--c-control-hover);
      color: var(--c-text-strong);
      box-shadow: inset 0 0 0 1px var(--c-line);
    }
  }

  .btn--toolbar-icon {
    justify-content: center;
    width: 32px;
    padding: 0;
  }

  // a menu row (a ⋯ item, a property pick)
  .btn--option {
    display: flex;
    justify-content: flex-start;
    width: 100%;
    min-height: 32px;
    height: auto;
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    background: none;
    box-shadow: none;
    color: var(--c-text);
    font: inherit;
    font-size: var(--fs-base);
    font-weight: inherit;
    letter-spacing: 0;
    line-height: inherit;
    text-align: left;
    text-transform: none;

    &:hover:not(:disabled, [aria-disabled]),
    &:focus-visible,
    &:active:not(:disabled, [aria-disabled]) {
      background: var(--c-control-hover);
      color: var(--c-text);
      box-shadow: none;
    }

    &:disabled,
    &[aria-disabled] {
      opacity: 1;
      color: var(--c-text-faint);
      cursor: default;
    }

    // the current choice: a light teal tint (a step stronger hovered)
    &.is-on,
    &[aria-pressed='true'] {
      background: color-mix(in srgb, var(--c-widget-accent) 12%, transparent);
    }

    &.is-on:hover:not(:disabled, [aria-disabled]),
    &[aria-pressed='true']:hover:not(:disabled, [aria-disabled]) {
      background: color-mix(in srgb, var(--c-widget-accent) 20%, transparent);
    }
  }

  // a 32×32 bare icon with a hover fill (Locate, Close)
  .btn--ghost {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border-radius: var(--radius-md);
    background: none;
    box-shadow: none;
    color: var(--text-quiet);
    font-size: inherit;
    letter-spacing: 0;
    text-transform: none;

    &:hover:not(:disabled, [aria-disabled]) {
      background: var(--field-hover);
      color: var(--text-strong);
      box-shadow: none;
    }

    &:active:not(:disabled, [aria-disabled]) {
      background: var(--field-hover);
      color: var(--text-strong);
      box-shadow: none;
    }
  }

  // a label with an icon, no fill, uppercase, hover colour only (Back)
  .btn--text {
    height: var(--size-control);
    padding: 0;
    background: none;
    box-shadow: none;
    color: var(--c-text);
    font: inherit;
    font-size: var(--fs-base);
    font-weight: 500;
    letter-spacing: 0.1em;
    line-height: inherit;
    text-transform: uppercase;

    &:hover:not(:disabled, [aria-disabled]),
    &:active:not(:disabled, [aria-disabled]) {
      background: none;
      color: var(--c-text-strong);
      box-shadow: none;
    }
  }

  // a template toolbar's + Add widget: 24px, muted
  .btn--text.btn--tiny {
    height: 24px;
    border-radius: var(--radius-sm);
    color: var(--c-text-muted);
    font-size: var(--fs-sm);
  }

  // a full-width dashed add (Add section)
  .btn--dashed {
    width: 100%;
    height: 40px;
    padding: 0;
    border: 1px dashed var(--c-line);
    border-radius: var(--radius-lg);
    background: none;
    box-shadow: none;
    color: var(--c-text);
    font: inherit;
    font-size: var(--fs-base);
    font-weight: 500;
    letter-spacing: 0.1em;
    text-transform: uppercase;

    &:hover:not(:disabled, [aria-disabled]),
    &:active:not(:disabled, [aria-disabled]) {
      border-color: var(--c-accent);
      background: none;
      color: var(--c-text-strong);
      box-shadow: none;
    }
  }

  // a full-width 32px filled add (an empty section's Add widget)
  .btn--subtle {
    width: 100%;
    height: 32px;
    padding: 0;
    background: var(--c-fill-hover);
    box-shadow: none;
    color: var(--c-text);
    font: inherit;
    font-size: var(--fs-sm);
    font-weight: inherit;
    letter-spacing: 0;
    text-transform: none;

    &:hover:not(:disabled, [aria-disabled]),
    &:active:not(:disabled, [aria-disabled]) {
      background: var(--c-fill-active);
      color: var(--c-text-strong);
      box-shadow: none;
    }
  }

  // an inline underlined text link (a hint, Customize timing)
  .btn--link {
    height: auto;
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

  // last: the focus ring wins over every variant's shadow (icon specificity included)
  .btn:focus-visible,
  .btn--icon:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }

  // dashed / subtle keep their own focus look (a border or fill, no ring): as they were
  .btn--dashed:focus-visible {
    outline: none;
    border-color: var(--c-accent);
    color: var(--c-text-strong);
    box-shadow: none;
  }

  .btn--subtle:focus-visible {
    outline: none;
    background: var(--c-fill-active);
    color: var(--c-text-strong);
    box-shadow: none;
  }
</style>
