<script>
  // The one text input with the field look (.field__input): Field's own text, multiline and number
  // inputs, and every bare input (dialogs, search boxes, the colour picker's hex and channels,
  // the slider's number box, the slug). `as="textarea"` for a multiline box. `attach` takes the
  // attachments a caller would put on the element ({@attach show(value)}); `element` binds it.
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
