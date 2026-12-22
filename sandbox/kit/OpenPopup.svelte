<!--
  A field (or any trigger) with its popup open underneath, anchored right: the one way to show
  an open popup in a mock. The trigger is the children; the popup is a `popup` snippet (a real
  Popover holding anything) or, with `options`, a Dropdown list.
    popup      snippet: what the Popover holds        options  [{ value, label }]: a Dropdown instead
    value      the picked option (Dropdown)           option   snippet (o, on): a dropdown list item's content
    label, width, align, tip, wholeTrigger   as on Popover (Dropdown: label, align)
-->
<script>
  import Popover from '../../src/editor/svelte/controls/Popover.svelte';
  import Dropdown from '../../src/editor/svelte/controls/Dropdown.svelte';
  let {
    children,
    popup,
    options = null,
    value = '',
    option,
    label = '',
    width,
    align,
    tip,
    wholeTrigger = false,
  } = $props();
  let anchor = $state();
</script>

<div class="kit-open" bind:this={anchor}>{@render children?.()}</div>
{#if anchor}
  {#if options}
    <Dropdown open {anchor} {options} {value} {option} {label} {align} />
  {:else}
    <Popover open {anchor} {label} {width} {align} {tip} {wholeTrigger}>{@render popup?.()}</Popover
    >
  {/if}
{/if}

<style lang="scss">
  .kit-open {
    min-width: 0;
  }
</style>
