<script>
  import Form from '../fields/Form.svelte';
  import { sectionFormSchema } from '../../forms/panels.js';

  let { live, file, at, sections } = $props();

  const id = $derived(sections[at]?.id || 'section');
  const title = $derived.by(() => {
    const n = sections[at]?.name;
    return (typeof n === 'string' && n.trim()) || `Section ${at + 1}`;
  });
  const schema = $derived.by(() => {
    const full = sectionFormSchema(live, { file, at, id, title });
    const style = full.tabs.find((t) => t.id === 'style');
    return { ...full, tabs: [], fields: style?.fields || [], surface: 'inline' };
  });
</script>

<Form {schema} {live} transient context={{ at, file }} />
