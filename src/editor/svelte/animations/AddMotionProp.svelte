<script>
  import Select from '../controls/Select.svelte';

  let { f, context = {} } = $props();

  const which = $derived(f.action === 'add-motion-to' ? 'to' : 'from');
</script>

<Select
  aria-label="Add a property"
  value=""
  placeholder="+ Property"
  options={(context.motionAddOptions?.(context.m, which) || []).map(([value, label]) => ({
    value,
    label,
  }))}
  onchange={(k) => k && context.add?.(which, k)}
/>
