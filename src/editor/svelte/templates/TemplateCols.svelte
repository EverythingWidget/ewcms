<script>
  import Form from '../fields/Form.svelte';
  import { templateColsFormSchema } from '../../forms/panels.js';
  import { ui } from '../state/ui.svelte.js';
  import { templateFile } from '../../../render/content/files.js';
  import { previewColumns, templateOfPath } from '../../../widgets/list/template-preview.js';

  let { live } = $props();

  const id = $derived(templateOfPath(ui.path || ''));
  const file = $derived(id ? templateFile(id) : '');
  const tpl = $derived.by(() => {
    return file ? live.current(file) || null : null;
  });
  const schema = $derived(file && tpl ? templateColsFormSchema(file, previewColumns(tpl)) : null);
</script>

{#if id && tpl && schema}
  <div class="template-cols">
    <span class="template-cols__label">Columns</span>
    <Form {schema} {live} transient />
  </div>
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .template-cols {
    @include row(var(--space-2));
    height: var(--size-control);
    max-width: 100%;
    padding: 0 var(--space-3);
    color: var(--c-text-quiet);
  }

  .template-cols__label {
    flex: none;
    font-size: var(--fs-sm);
    line-height: var(--lh-16);
    white-space: nowrap;
  }

  .template-cols :global(.field) {
    flex: 1;
    min-width: 168px;
    margin: 0;
  }
</style>
