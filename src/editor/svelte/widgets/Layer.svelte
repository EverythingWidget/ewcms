<script>
  import Field from '../fields/Field.svelte';
  import SegmentedControl from '../controls/SegmentedControl.svelte';
  import { layerWidget } from '../../overlay/layout-ops.js';
  import { widgetAt } from '../../lib/widget-at.js';

  let { live, f, half = false } = $props();

  const layer = (dir) => {
    const loc = widgetAt(live, f);
    if (loc) layerWidget(live.store, loc.file, loc.at, loc.j, dir);
  };
</script>

{#snippet layerIcon(front)}
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    {#if front}
      <rect
        x="1.5"
        y="1.5"
        width="9"
        height="9"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-dasharray="2 1.5"
      />
      <rect x="5.5" y="5.5" width="9" height="9" rx="1.5" fill="currentColor" />
    {:else}
      <rect x="5.5" y="5.5" width="9" height="9" rx="1.5" fill="currentColor" />
      <rect
        x="1.5"
        y="1.5"
        width="9"
        height="9"
        rx="1.5"
        fill="var(--c-card)"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-dasharray="2 1.5"
      />
    {/if}
  </svg>
{/snippet}

<Field label="Layer" {half}>
  <div class="layer__row">
    <SegmentedControl
      mode="buttons"
      variant="hset"
      label="Layer"
      title="Layer"
      options={[
        {
          value: 'forward',
          text: 'Bring forward',
          title: 'Bring forward (])',
          onclick: () => layer(1),
        },
        {
          value: 'backward',
          text: 'Send backward',
          title: 'Send backward ([)',
          onclick: () => layer(-1),
        },
      ]}
    >
      {#snippet content(o)}{@render layerIcon(o.value === 'forward')}{/snippet}
    </SegmentedControl>
  </div>
</Field>

<style lang="scss">
  .layer__row {
    display: flex;
    grid-column: 1 / -1;
    align-items: center;
    gap: var(--space-3);
  }
</style>
