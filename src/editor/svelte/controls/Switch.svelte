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
    'aria-describedby': describedBy,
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
  aria-describedby={describedBy}
  {title}
  {onfocus}
  onchange={(e) => onchange?.(e.currentTarget.checked)}
/>

<style lang="scss">
  .switch {
    flex: none;
    appearance: none;
    margin: 0;
    margin-inline-start: var(--switch-margin-start, 0);
    width: 32px;
    height: 16px;
    border-radius: var(--radius-pill);
    cursor: pointer;
    background: radial-gradient(circle, var(--c-text-quiet) 5px, transparent 6px) 0 0 / 16px 16px
      no-repeat var(--c-switch);
    box-shadow: inset 0 0 0 1px var(--c-switch-line);
    transition:
      background-position var(--dur-fast),
      background-color var(--dur-fast);
  }

  .switch:checked {
    background-image: radial-gradient(circle, var(--c-bg) 5px, transparent 6px);
    background-position: 16px 0;
    background-color: var(--c-text);
    box-shadow: none;
  }

  .switch:focus-visible {
    outline: none;
    box-shadow:
      0 0 0 2px var(--c-bg),
      0 0 0 3px var(--focus-line);
  }
</style>
