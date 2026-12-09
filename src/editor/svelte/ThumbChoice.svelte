<!--
  A building block: a choice of 2–5 options, each a thumbnail with its label
  under it (a Field's control, put in Field's children). The picking, keyboard and radio roles are
  the SegmentedControl's (variant "thumbs": separate tiles, a ring on the picked one); the caller
  draws each thumbnail with the `thumb` snippet (option) => …, e.g. a mini page outline.
    options   [{ value, text, … }] as SegmentedControl
    value / unset / onchange / onfocus / label / labelledby   as SegmentedControl
    disabled  quiet colours, no clicks
    thumb     snippet (option): the picture in the tile
-->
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
