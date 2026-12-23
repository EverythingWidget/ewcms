<script>
  let { tone = 'default', flush = false, clip = false, class: cls, children, ...rest } = $props();
  const boxed = $derived(tone === 'warn' || tone === 'error');
  const role = $derived(tone === 'warn' ? 'status' : tone === 'error' ? 'alert' : undefined);
</script>

<div
  class={['hint', boxed && `hint--${tone}`, flush && 'hint--flush', clip && 'hint--clip', cls]}
  {role}
  {...rest}
>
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
  :where(.hint) {
    margin: var(--hint-margin, 0);
    color: var(--hint-color, var(--c-text-quiet));
  }

  .hint {
    display: flex;
    align-items: center;
    gap: var(--hint-gap, var(--space-2));
    min-height: var(--hint-min-height, auto);
    font-size: var(--fs-sm);
    line-height: var(--lh-16);
  }

  .hint--clip {
    display: block;
    overflow: hidden;
    min-width: 0;
    height: var(--lh-16);
    white-space: nowrap;
    text-overflow: ellipsis;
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
    width: var(--space-3);
    height: var(--space-4);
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
