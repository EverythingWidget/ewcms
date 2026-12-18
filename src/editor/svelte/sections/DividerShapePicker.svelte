<script>
  import ThumbChoice from '../controls/ThumbChoice.svelte';
  import { DIVIDER_SHAPES, dividerPath } from '../../../render/layout/divider.js';

  let { value = '', onpick, labelledby = undefined } = $props();

  const OPTIONS = [
    { value: '', text: 'None' },
    ...DIVIDER_SHAPES.map((shape) => ({
      value: shape,
      text: shape[0].toUpperCase() + shape.slice(1),
    })),
  ];
  const TILE_REPEATS = { wave: 2, scallop: 2, jagged: 2 };
  const tileOf = (shape) => dividerPath(shape, TILE_REPEATS[shape] || 1);
</script>

<div class="divider-shape-picker">
  <ThumbChoice
    label={labelledby ? undefined : 'Shape'}
    {labelledby}
    options={OPTIONS}
    {value}
    onchange={onpick}
  >
    {#snippet thumb(o)}
      <svg viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true">
        {#if o.value}
          {@const tile = tileOf(o.value)}
          <path d={tile.d} transform="scale({200 / tile.width} 1)" />
        {:else}
          <rect x="0" y="92" width="200" height="8" />
        {/if}
      </svg>
    {/snippet}
  </ThumbChoice>
</div>

<style lang="scss">
  .divider-shape-picker :global(.segmented-control--thumbs) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .divider-shape-picker :global(.thumb-choice__pic) {
    aspect-ratio: auto;
    height: 24px;
  }

  .divider-shape-picker path,
  .divider-shape-picker rect {
    fill: currentcolor;
  }
</style>
