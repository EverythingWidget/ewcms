<script>
  import Button from '../controls/Button.svelte';

  let { context = {}, half = false } = $props();
</script>

<div class:is-half={half}>
  <Button type="submit" variant="primary" disabled={!context.clean || context.busy}>Create source</Button>
</div>
