<script>
  const SHARES = {
    'height-third': 1 / 3,
    'height-half': 1 / 2,
    'height-full': 1,
  };

  let { name } = $props();
  const share = $derived(SHARES[name] || 0);
</script>

<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
  {#if name === 'width-inside' || name === 'width-edge'}
    <rect class="section-icon__frame" x="2.5" y="1.5" width="11" height="13" rx="1.5" />
    {#if name === 'width-edge'}
      <rect x="1" y="5.5" width="14" height="5" rx="0.5" />
    {:else}
      <rect x="5.5" y="5.5" width="5" height="5" rx="0.5" />
    {/if}
  {:else if name === 'height-rows'}
    <rect class="section-icon__frame" x="2.5" y="1.5" width="11" height="13" rx="1.5" />
    <rect x="4" y="3" width="8" height="5" rx="0.5" />
    <path class="section-icon__frame" d="M4 10.5h8M4 12.5h8" />
  {:else if share}
    <rect class="section-icon__frame" x="2.5" y="1.5" width="11" height="13" rx="1.5" />
    <rect x="4" y="3" width="8" height={10 * share} rx="0.5" />
  {:else if name === 'cookie-bar'}
    <rect class="section-icon__frame" x="2.5" y="1.5" width="11" height="13" rx="1.5" />
    <path class="section-icon__frame" d="M4.5 4.5h7M4.5 6.5h5M4.5 8.5h6" />
    <rect x="2.5" y="11" width="11" height="3.5" rx="0.5" />
  {:else if name === 'cookie-pill'}
    <rect class="section-icon__frame" x="2.5" y="1.5" width="11" height="13" rx="1.5" />
    <path class="section-icon__frame" d="M4.5 4.5h7M4.5 6.5h5M4.5 8.5h6" />
    <rect x="8.5" y="10.5" width="4.5" height="2.5" rx="1.25" />
  {:else}
    <rect x="4" y="6.5" width="8" height="3" rx="0.5" />
    <path class="section-icon__frame" d="M2.5 4.5h11M2.5 11.5h11" />
  {/if}
</svg>

<style>
  svg {
    flex: none;
    fill: currentcolor;
  }

  .section-icon__frame {
    fill: none;
    stroke: currentcolor;
    stroke-width: 1;
    opacity: var(--o-dim);
  }
</style>
