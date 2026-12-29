<script>
  import Form from './Form.svelte';
  import { embeddedFormSchema } from '../../forms/embed.js';

  let { f, live, context = {}, sourceIds = [], onsource = undefined } = $props();

  const schema = $derived(embeddedFormSchema(f, live, { sourceIds }));
</script>

{#if schema}
  <div
    class={[
      'embedded-form',
      schema.live === 'widget-source' && 'embedded-form--source',
      schema.live === 'list-lead' && 'embedded-form--lead',
    ]}
  >
    <Form {schema} {live} {sourceIds} {onsource} {context} transient />
  </div>
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .embedded-form--source {
    @include stack(var(--space-3));
    grid-column: 1 / -1;
  }

  .embedded-form--lead {
    @include stack(var(--space-3));
    min-width: 0;
  }
</style>
