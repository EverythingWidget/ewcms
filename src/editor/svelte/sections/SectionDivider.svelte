<script>
  import Form from '../fields/Form.svelte';
  import DividerShapePicker from './DividerShapePicker.svelte';
  import { sectionFormSchema } from '../../forms/panels.js';
  import { dividerOf } from '../../../render/layout/divider.js';
  import { writeFormField } from '../../forms/write.js';

  let { live, file, at, sections } = $props();

  const id = $derived(sections[at]?.id || 'section');
  const title = $derived.by(() => {
    const n = sections[at]?.name;
    return (typeof n === 'string' && n.trim()) || `Section ${at + 1}`;
  });
  const divider = $derived(dividerOf(sections[at]));
  const schema = $derived.by(() => {
    const full = sectionFormSchema(live, { file, at, id, title });
    const tab = full.tabs.find((t) => t.id === 'divider');
    return { ...full, tabs: [], fields: tab?.fields || [], surface: 'inline' };
  });
</script>

<Form {schema} {live} transient context={{ at, file }} slots={divider ? { dividerShape } : {}}>
</Form>

{#snippet dividerShape()}
  <DividerShapePicker
    labelledby="divider-shape"
    value={divider.shape}
    onpick={(shape) =>
      writeFormField(
        live,
        {
          file,
          ptr: `/sections/${at}/divider/shape`,
          pointer: '/divider/shape',
          type: 'divider-shape',
          write: 'divider',
        },
        shape,
        { at, file },
      )}
  />
{/snippet}
