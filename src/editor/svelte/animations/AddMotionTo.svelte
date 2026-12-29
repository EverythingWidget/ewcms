<script>
  import Select from '../controls/Select.svelte';

  let { context = {} } = $props();
</script>

<Select
  aria-label="Add a property"
  value=""
  placeholder="+ Property"
  options={(context.motionAddOptions?.(context.m, 'to') || []).map(([value, label]) => ({
    value,
    label,
  }))}
  onchange={(k) => k && context.add?.('to', k)}
/>
