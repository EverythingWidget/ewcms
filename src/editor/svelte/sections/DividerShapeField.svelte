<script>
  import Field from '../fields/Field.svelte';
  import DividerShapePicker from './DividerShapePicker.svelte';
  import { dividerOf } from '../../../render/layout/divider.js';
  import { shownSection } from '../../lib/item-section.js';

  let { f, live, context = {}, setValue } = $props();

  const divider = $derived.by(() => {
    live.current(f.file);
    const at = context.at;
    const section =
      at !== undefined ? shownSection(live.store, f.file, at) : live.get(f.file, f.ptr.replace(/\/shape$/, ''));
    return dividerOf(section?.divider ? section : { divider: live.get(f.file, f.ptr.replace(/\/shape$/, '')) });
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
