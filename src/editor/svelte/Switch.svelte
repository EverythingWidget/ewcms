<script>
  let {
    checked = false,
    onchange,
    label,
    labelledby,
    title,
    disabled = false,
    onfocus,
    class: cls,
  } = $props();
</script>

<input
  type="checkbox"
  role="switch"
  class={['switch', cls]}
  {checked}
  {disabled}
  aria-label={label}
  aria-labelledby={labelledby}
  {title}
  {onfocus}
  onchange={(e) => onchange?.(e.currentTarget.checked)}
/>

<style lang="scss">
  :global(.switch) {
    flex: none;
    appearance: none;
    margin: 0;
    width: var(--size-control);
    height: 20px;
    border-radius: var(--radius-pill);
    cursor: pointer;
    background: radial-gradient(circle, var(--c-text-quiet) 6px, transparent 7px) 0 0 / 20px 20px
      no-repeat var(--c-switch);
    box-shadow: inset 0 0 0 1px var(--c-switch-line);
    transition:
      background-position var(--dur-fast),
      background-color var(--dur-fast);
  }

  :global(.switch:checked) {
    background-image: radial-gradient(circle, var(--c-bg) 6px, transparent 7px);
    background-position: 12px 0;
    background-color: var(--c-text);
    box-shadow: none;
  }

  :global(.switch:focus-visible) {
    outline: none;
    box-shadow:
      0 0 0 2px var(--c-bg),
      0 0 0 3px var(--focus-line);
  }

  :global(.pane__head .switch),
  :global(.field__label > .switch) {
    margin-inline-start: auto;
  }

  :global(.field__inherit + .switch) {
    margin-left: 0;
  }
</style>
