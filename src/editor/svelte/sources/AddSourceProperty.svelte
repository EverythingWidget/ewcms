<script>
  import Button from '../controls/Button.svelte';

  let { context = {}, half = false } = $props();
</script>

<div class:is-half={half}>
  <Button type="submit" variant="primary" disabled={!context.addLabel?.trim?.() && !String(context.addLabel || '').trim()}
    >Add property</Button
  >
</div>
