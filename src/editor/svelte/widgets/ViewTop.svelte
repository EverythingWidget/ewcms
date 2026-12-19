<script>
  import Button from '../controls/Button.svelte';
  import { locate } from '../../overlay/reveal.js';

  let { bridge, id, onback } = $props();
</script>

<div class="view-top">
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
  @use '../../styles/mixins' as *;

  .view-top {
    @include row(var(--space-2));
    flex: none;
    justify-content: space-between;
    height: var(--size-control);
  }
</style>
