<script>
  import SegmentedControl from './SegmentedControl.svelte';

  let {
    options,
    value,
    unset,
    onchange,
    onfocus,
    label,
    labelledby,
    disabled = false,
    thumb,
  } = $props();
</script>

{#snippet tile(o)}
  <span class="thumbc__pic" aria-hidden="true">{@render thumb?.(o)}</span>
  <span class="thumbc__label">{o.text}</span>
{/snippet}

<div class="thumbc">
  <SegmentedControl
    variant="thumbs"
    {options}
    {value}
    {unset}
    {onchange}
    {onfocus}
    {label}
    {labelledby}
    {disabled}
    content={tile}
  />
</div>

<style lang="scss">
  .thumbc__pic {
    display: block;
    aspect-ratio: 4 / 3;
  }

  .thumbc__pic :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }

  .thumbc__label {
    text-align: center;
    font-size: var(--fs-sm);
    line-height: 16px;
  }
</style>
