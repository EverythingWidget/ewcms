<script>
  import SegmentedControl from './SegmentedControl.svelte';

  let {
    options,
    value,
    onchange,
    onfocus,
    label,
    labelledby,
    describedBy,
    disabled = false,
    thumb,
  } = $props();
</script>

{#snippet tile(o)}
  <span class="thumb-choice__pic" aria-hidden="true">{@render thumb?.(o)}</span>
  <span class="thumb-choice__label">{o.text}</span>
{/snippet}

<div class="thumb-choice">
  <SegmentedControl
    variant="thumbs"
    {options}
    {value}
    {onchange}
    {onfocus}
    {label}
    {labelledby}
    {describedBy}
    {disabled}
    content={tile}
  />
</div>

<style lang="scss">
  .thumb-choice__pic {
    display: block;
    aspect-ratio: 4 / 3;
  }

  .thumb-choice__pic :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }

  .thumb-choice__label {
    text-align: center;
    font-size: var(--fs-sm);
    line-height: var(--lh-16);
  }
</style>
