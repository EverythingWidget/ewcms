<script>
  import Form from '../fields/Form.svelte';
  import { widgetSourceLiveSchema } from '../../forms/source.js';

  let { g, live, base, sourceIds, onsource } = $props();

  const schema = $derived(widgetSourceLiveSchema(live, g.file, base, sourceIds));
</script>

<div class="widget-source">
  <Form {schema} {live} {sourceIds} {onsource} transient />
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .widget-source {
    @include stack(var(--space-3));
    grid-column: 1 / -1;
  }
</style>
