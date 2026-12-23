<script>
  import ColorPickerPopover from './ColorPickerPopover.svelte';

  let {
    open = $bindable(false),
    anchor,
    ignore = [],
    label = '',
    value,
    onchange,
    live,
    holdKey = '',
    head,
    trigger,
  } = $props();

  let clicked = $state();
  const close = () => (open = false);
  function toggle(e) {
    clicked = e.currentTarget;
    open = !open;
  }
</script>

{@render trigger({ open, toggle })}

{#snippet wellHead()}
  {@render head(close)}
{/snippet}

<ColorPickerPopover
  {open}
  anchor={anchor ?? clicked}
  {ignore}
  {label}
  {value}
  {onchange}
  onclose={close}
  {live}
  holdKey={open ? holdKey : ''}
  head={head ? wellHead : undefined}
/>
