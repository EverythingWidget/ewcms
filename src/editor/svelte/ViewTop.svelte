<!--
  The top of a widget's settings (WidgetInspector.svelte), one
  level under the list of sections: a 32px row, ← Back (to the list, SectionsList.svelte; Esc
  or a click on empty space in the preview too) and Locate (the preview scrolls to it).
    bridge, id (the widget's), onback
-->
<script>
  import Button from './Button.svelte';
  import { locate } from '../reveal.js';

  let { bridge, id, onback } = $props();
</script>

<div class="top">
  <Button variant="text" icon="arrow-left" title="Back to the sections" onclick={onback}>Back</Button>
  <Button
    size="small"
    icon="location-crosshairs"
    iconOnly
    label="Show it in the preview"
    title="Show in preview"
    onclick={() => locate(bridge, id)}
  />
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  // [ ← Back            locate ]: 32px on the panel's 12px edges (Back's arrow where the page
  // head's back arrow is)
  .top {
    @include row(var(--space-2));
    flex: none;
    justify-content: space-between;
    height: var(--size-control);
  }
</style>
