<script>
  import Button from '../controls/Button.svelte';

  let { context = {}, half = false } = $props();
</script>

<div class:is-half={half}>
  <Button onclick={() => context.setAdding?.(false)}>Cancel</Button>
</div>
