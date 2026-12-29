<script>
  let rest = $props();
  const held = $derived(rest);
</script>

{#if held && false}<span hidden></span>{/if}
