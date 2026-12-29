<script>
  import Hint from '../controls/Hint.svelte';
  import { SITE } from '../../../render/content/files.js';

  let { live } = $props();

  const socialLinks = $derived.by(() => {
    const list = live.get(SITE, '/social');
    return Array.isArray(list) ? list : [];
  });
</script>

{#if socialLinks.length}
  <ul class="header-part__social">
    {#each socialLinks as s, i (s?.id ?? i)}
      <li>{s?.label ?? s?.url}</li>
    {/each}
  </ul>
{:else}
  <Hint>No social links yet. Add them in Site settings › Social links.</Hint>
{/if}
