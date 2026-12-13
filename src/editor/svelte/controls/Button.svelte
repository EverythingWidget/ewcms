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

  const solo = $derived(!!icon && !children && !label);
  const classes = $derived([
    'button',
    variant !== 'default' && `button--${variant}`,
    solo && 'button--solo',
    wide && 'button--wide',
    wide && role === 'menuitem' && 'button--start',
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
  @use '../../styles/mixins' as *;

  .button {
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
    line-height: var(--lh-16);
    letter-spacing: var(--ls-06);
    text-transform: uppercase;
    font-weight: var(--fw-medium);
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

  .button--primary {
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

  .button--danger {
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

  .button--solo {
    width: var(--btn-height, var(--size-control));
    padding: 0;
  }

  .button:not(.button--ghost, .button--link).button--solo {
    font-size: var(--fs-lg);
  }

  .button--wide {
    width: 100%;
  }

  .button--ghost {
    padding: 0 var(--space-4);
    border-radius: var(--radius-md);
    background: none;
    box-shadow: none;
    color: var(--c-text);
    font-family: inherit;
    font-size: var(--fs-base);
    font-weight: var(--fw-medium);
    letter-spacing: 0;
    text-transform: none;

    &:hover:not(:disabled, [aria-disabled]),
    &:active:not(:disabled, [aria-disabled]) {
      background: var(--field-hover);
      color: var(--c-text-strong);
      box-shadow: none;
    }

    &.is-on,
    &.is-open,
    &[aria-pressed='true'],
    &[aria-expanded='true'] {
      background: var(--field-hover);
      color: var(--c-text-strong);
      box-shadow: none;
    }
  }

  .button--ghost.button--solo {
    width: var(--btn-height, var(--size-control));
    padding: 0;
  }

  // text buttons (Edit text, the style, + Property): 8px sides, so their first glyph sits about
  // as far from the bar's edge as an icon button's glyph
  :global(.widget-toolbar__bar) .button--ghost:not(.button--solo) {
    padding-inline: var(--space-2);
  }


  .button--start {
    justify-content: flex-start;
    padding-inline: var(--space-2);
  }

  .button--link {
    height: var(--btn-height, auto);
    padding: 0;
    border-radius: 0;
    background: none;
    box-shadow: none;
    color: var(--c-text-quiet);
    font: inherit;
    font-size: inherit;
    font-weight: inherit;
    letter-spacing: 0;
    line-height: var(--lh-16);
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

  .button:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
</style>
