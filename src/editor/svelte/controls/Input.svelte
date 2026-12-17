<script>
  let { as = 'input', value = $bindable(), element = $bindable(undefined), invalid = false, class: cls, attach: attachments = [], children, ...rest } = $props();
  const run = (node) => {
    const offs = attachments.map((a) => a?.(node));
    return () => offs.forEach((off) => off?.());
  };
</script>
{#if as === 'textarea'}
  <textarea bind:this={element} bind:value class={['field__input', invalid && 'is-invalid', cls]} {...rest} {@attach run}></textarea>
{:else if as === 'div'}
  <div bind:this={element} class={['field__input', invalid && 'is-invalid', cls]} {...rest} {@attach run}>
    {@render children?.()}</div
  >
{:else}
  <input bind:this={element} bind:value class={['field__input', invalid && 'is-invalid', cls]} {...rest} {@attach run} />
{/if}
