<!-- One row of an option list: the label (or your `option` snippet; `center` aligns its parts in the middle), a reserved 12px tick slot.
  Dropdown draws every row with it; put it in any Popover for a list with your own content. -->
<script>
  let {
    id,
    item,
    on = false,
    active = false,
    two = false,
    center = false,
    option,
    onpick,
    onpointerdown,
  } = $props();
</script>

<!-- svelte-ignore a11y_interactive_supports_focus, a11y_click_events_have_key_events -->
<div
  {id}
  class={[
    'option-row__opt',
    on && 'is-on',
    active && 'is-active',
    item.disabled && 'is-off',
    two && 'is-two',
  ]}
  role="option"
  aria-selected={on}
  aria-disabled={item.disabled || undefined}
  {onpointerdown}
  onclick={onpick}
>
  <span class={['option-row__lab', center && 'is-center']}>
    {#if option}{@render option(item, on)}{:else}<span class="option-row__text">{item.label}</span
      >{#if item.hint}<span class="option-row__hint">{item.hint}</span>{/if}{/if}
  </span>
  <i class={['fa-solid fa-check option-row__check', !on && 'is-off']} aria-hidden="true"></i>
</div>

<style lang="scss">
  .option-row__opt {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--size-control);
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    color: var(--c-text);
    font-size: var(--fs-base);
    cursor: pointer;

    &.is-on {
      background: var(--c-dropdown-on);
    }

    &.is-active {
      box-shadow: inset 0 0 0 1px var(--c-accent);
    }

    &.is-off {
      color: var(--c-text-faint);
      cursor: default;
    }

    &:hover:not(.is-off) {
      background: var(--c-control-hover);
    }

    &.is-on:hover:not(.is-off) {
      background: var(--c-dropdown-on);
    }

    &.is-two {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 12px;
      align-items: center;
      column-gap: var(--space-2);
      padding-block: var(--space-1);

      .option-row__lab {
        flex-direction: column;
        align-items: stretch;
        gap: 0;
      }

      .option-row__check {
        grid-column: 2;
        grid-row: 1 / span 2;
      }
    }
  }

  .option-row__lab {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    overflow: hidden;

    &.is-center {
      align-items: center;
    }
  }

  .option-row__text,
  .option-row__lab > :not(.option-row__hint) {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .option-row__hint {
    flex: none;
    margin-inline-start: auto;
    color: var(--c-text-quiet);
    font-size: var(--fs-xs);
  }

  .option-row__check {
    flex: none;
    width: 12px;
    color: var(--c-accent);
    font-size: var(--fs-xs);
    text-align: center;

    &.is-off {
      visibility: hidden;
    }
  }
</style>
