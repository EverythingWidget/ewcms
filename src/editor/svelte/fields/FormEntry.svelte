<script>
  import { formEntry } from './registry.js';

  let {
    f,
    live,
    context = {},
    half = false,
    bridge = null,
    sourceIds = [],
    onsource = undefined,
    bindings = null,
    setValue = undefined,
    extra = {},
    g = {},
  } = $props();

  const Entry = $derived(formEntry(f));
</script>

{#if Entry}
  <Entry
    {f}
    {live}
    {context}
    {half}
    {bridge}
    {sourceIds}
    {onsource}
    {bindings}
    {setValue}
    {extra}
    {g}
  />
{/if}
