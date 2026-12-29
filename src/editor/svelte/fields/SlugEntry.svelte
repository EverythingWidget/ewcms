<script>
  import SlugField from './SlugField.svelte';

  let { f, live, context = {}, setValue } = $props();
</script>

<SlugField
  files={context.files || live.files}
  value={live.get(f.file, f.ptr)}
  onvalue={(value) => setValue(f, value)}
/>
