<script>
  import SourceField from '../sources/SourceField.svelte';
  import { sourceFile } from '../../../render/content/files.js';

  let { f, live, sourceIds = [], onsource } = $props();

  const itemsOf = (id) => {
    const list = live.get(sourceFile(id), '/items');
    return Array.isArray(list) ? list : [];
  };
</script>

<SourceField
  store={live.store}
  mode="source"
  label={f.label}
  value={live.get(f.file, f.ptr)}
  unsaved={live.changed(f.file, f.ptr)}
  none={f.empty ?? null}
  {sourceIds}
  {itemsOf}
  {onsource}
  onpick={(v) => live.store.set(f.file, f.ptr, v ?? '', { source: 'panel', structure: true })}
  onclear={() => live.store.remove(f.file, f.ptr, { source: 'panel', structure: true })}
/>
