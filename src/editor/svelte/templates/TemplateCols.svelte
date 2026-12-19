<script>
  import Field from '../fields/Field.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { templateFile } from '../../../render/content/files.js';
  import {
    previewColumns,
    previewWithColumns,
    templateOfPath,
  } from '../../../widgets/list/template-preview.js';

  let { live } = $props();

  const COLUMNS = ['1', '2', '3', '4', '5', '6'].map((n) => [n, n]);
  const id = $derived(templateOfPath(ui.path || ''));
  const file = $derived(id ? templateFile(id) : '');
  const tpl = $derived.by(() => {
    return file ? live.current(file) || null : null;
  });
  const setColumns = (v) => {
    if (!file) return;
    live.store.set(file, '/preview', previewWithColumns(tpl?.preview, Number(v)), {
      source: 'panel',
      structure: true,
    });
  };
</script>

{#if id && tpl}
  <div class="template-cols">
    <span class="template-cols__label">Columns</span>
    <Field
      edit={`${file}#/preview/columns`}
      label="Columns"
      type="seg"
      bare
      value={String(previewColumns(tpl))}
      options={COLUMNS}
      unsaved={live.changed(file, '/preview/columns')}
      onvalue={setColumns}
    />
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
