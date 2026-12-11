<script>
  import ColorPicker from './ColorPicker.svelte';
  import Popover from '../controls/Popover.svelte';
  import { bindColorHold } from './color-picker-hold.js';

  let {
    open = false,
    anchor,
    ignore = [],
    label = '',
    value,
    onchange,
    onclose,
    live,
    holdKey = '',
    head,
  } = $props();

  $effect(() => bindColorHold(live?.store, open, holdKey));
</script>

<Popover {open} {anchor} {ignore} width={288} {label} {onclose}>
  {#if open}
    {#if head}
      <div class="color-picker-popover">
        {@render head()}
        <ColorPicker {value} {onchange} />
      </div>
    {:else}
      <ColorPicker {value} {onchange} />
    {/if}
  {/if}
</Popover>

<style lang="scss">
  .color-picker-popover {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
</style>
