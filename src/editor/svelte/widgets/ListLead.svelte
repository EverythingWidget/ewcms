<script>
  import Form from '../fields/Form.svelte';
  import { listLeadLiveSchema } from '../../forms/source.js';

  let { g, live, base, sourceIds, onsource } = $props();

  const schema = $derived(listLeadLiveSchema(live, g.file, base));
</script>

<div class="list-lead">
  <Form {schema} {live} {sourceIds} {onsource} transient />
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .list-lead {
    @include stack(var(--space-3));
    min-width: 0;
  }
</style>
