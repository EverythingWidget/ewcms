<script>
  import Button from './Button.svelte';
  import { locate } from '../reveal.js';

  let { bridge, id, onback } = $props();
</script>

<div class="top">
  <Button icon="arrow-left" aria-label="Back to the sections" title="Back to the sections" onclick={onback} />
  <Button
    variant="ghost"
    icon="location-crosshairs"
    aria-label="Show it in the preview"
    title="Show in preview"
    onclick={() => locate(bridge, id)}
  />
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .top {
    @include row(var(--space-2));
    flex: none;
    justify-content: space-between;
    height: var(--size-control);
  }
</style>
