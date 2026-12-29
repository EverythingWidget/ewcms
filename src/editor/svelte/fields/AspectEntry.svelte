<script>
  import AspectField from './AspectField.svelte';

  let { f, context = {}, setValue } = $props();
</script>

<AspectField
  widget={context.widget || {}}
  shownRows={context.shownRows ?? 1}
  label={f.label}
  onvalue={(value) => setValue(f, value)}
/>
