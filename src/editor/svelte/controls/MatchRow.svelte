<script>
  let {
    left,
    right,
    between = 'is',
    disabled = false,
    align = 'center',
    class: className = '',
    ...rest
  } = $props();
</script>

<div
  class={['match-row', `match-row--${align}`, className]}
  aria-disabled={disabled || undefined}
  data-match-row
  {...rest}
>
  {@render left()}
  <span class="match-row__between">{between}</span>
  {@render right()}
</div>

<style lang="scss">
  .match-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    gap: var(--space-2);
    align-items: center;
  }

  .match-row--end {
    align-items: end;

    .match-row__between {
      height: var(--size-control);
      line-height: var(--size-control);
    }
  }

  .match-row__between {
    color: var(--c-text-quiet);
  }

  .match-row[aria-disabled] .match-row__between {
    opacity: var(--o-disabled);
  }
</style>
