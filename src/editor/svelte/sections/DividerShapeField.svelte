<script>
  import Field from '../fields/Field.svelte';
  import DividerShapePicker from './DividerShapePicker.svelte';
  import { dividerOf } from '../../../render/layout/divider.js';
  import { shownSection } from '../../lib/item-section.js';

  let { f, live, setValue } = $props();

  const divider = $derived.by(() => {
    live.current(f.file);
    const parts = String(f.ptr || '').split('/');
    const i = parts.indexOf('sections');
    const key = i >= 0 ? parts[i + 1] : '';
    const sections = live.get(f.file, '/sections') || [];
    const at = /^\d+$/.test(key) ? Number(key) : sections.findIndex((s) => s?.id === key);
    const section = at >= 0 ? shownSection(live.store, f.file, at) : null;
    const own = live.get(f.file, String(f.ptr || '').replace(/\/shape$/, ''));
    return dividerOf(section?.divider ? section : { divider: own });
  });
</script>

<Field
  edit={f.edit}
  label={f.label}
  labelId={f.labelId}
  type="boolean"
  value={!!divider}
  unsaved={live.changed(f.file, f.ptr)}
  onvalue={(on) => setValue(f, on)}
/>
{#if divider}
  <DividerShapePicker
    labelledby={f.labelId || 'divider-shape'}
    value={divider.shape}
    onpick={(shape) => setValue(f, shape)}
  />
{/if}
