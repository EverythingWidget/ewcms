<script>
  // A Hint has no margin of its own; the container's gap spaces it. `flush` adds `hint--flush`.
  let { tone = 'default', flush = false, class: cls, children, ...rest } = $props();
  const boxed = $derived(tone === 'warn' || tone === 'error');
  const role = $derived(tone === 'warn' ? 'status' : tone === 'error' ? 'alert' : undefined);
</script>

<div class={['hint', boxed && `hint--${tone}`, flush && 'hint--flush', cls]} {role} {...rest}>
  {#if boxed}
    <span class="hint__icon" aria-hidden="true"
      ><i class="fa-solid fa-triangle-exclamation"></i></span
    >
    <div class="hint__text">{@render children?.()}</div>
  {:else}
    {@render children?.()}
  {/if}
</div>

<style lang="scss">
  :global(:where(.hint)) {
    margin: 0;
    color: var(--c-text-quiet);
  }

  .hint {
    // a trailing (i) is spaced by the row's gap, as a field label spaces its own
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--fs-sm);
    line-height: var(--lh-16);
  }

  .hint--warn,
  .hint--error {
    display: flex;
    align-items: flex-start;
    gap: var(--space-2);
    padding: var(--space-2);
    border-radius: var(--radius-md);
  }

  .hint--warn {
    color: var(--c-notice);
    background: color-mix(in srgb, var(--c-notice) 10%, var(--surface));
  }

  .hint--error {
    color: var(--c-error);
    background: color-mix(in srgb, var(--c-error) 10%, var(--surface));
  }

  .hint__icon {
    display: grid;
    flex: none;
    place-items: center;
    width: 12px;
    height: 16px;
    font-size: var(--fs-2xs);
  }

  .hint__text {
    flex: 1;
    min-width: 0;
  }

  .hint :global(button) {
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;

    &:focus-visible {
      outline: none;
      box-shadow: var(--focus-ring);
    }
  }
</style>
