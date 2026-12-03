<!--
  The only place a ColorPicker opens in a Popover: 288px, centred on its anchor, one undo
  step while it is open (live.store.hold of holdKey until it closes or unmounts, and when
  holdKey changes: release the old, hold the new). ColorSlot and Theme › Color's Custom
  (ColorElement.svelte) use it; a Custom picker passes a head (back + the role name).
    open, anchor, ignore, label, onclose   the Popover's (width is 288)
    value, onchange                        the ColorPicker's
    live, holdKey                          one undo step: hold while open && live?.store && holdKey
    head                                   optional snippet above the picker
-->
<script>
  import ColorPicker from './ColorPicker.svelte';
  import Popover from './Popover.svelte';
  import { bindColorHold } from '../lib/color-picker-hold.js';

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
      <div class="cpop">
        {@render head()}
        <ColorPicker {value} {onchange} />
      </div>
    {:else}
      <ColorPicker {value} {onchange} />
    {/if}
  {/if}
</Popover>

<style lang="scss">
  // ColorElement's Custom: back + the role name, then the picker (the same gap as today)
  .cpop {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
</style>
