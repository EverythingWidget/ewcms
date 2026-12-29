<script>
  import Form from './Form.svelte';
  import { embeddedFormSchema } from '../../forms/embed.js';

  let { f, live, context = {}, sourceIds = [], onsource = undefined } = $props();

  const schema = $derived(embeddedFormSchema(f, live, { sourceIds }));
</script>

{#if schema}
  <div class={schema.id === 'widget-source' ? 'widget-source' : undefined}>
    <Form {schema} {live} {sourceIds} {onsource} {context} transient />
  </div>
{/if}
