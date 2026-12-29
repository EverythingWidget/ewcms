<script>
  import GridPositionField from './GridPositionField.svelte';

  let { context = {}, f, setValue } = $props();
</script>

<GridPositionField shown={context.shown} onvalue={(value) => setValue(f, value)} />
