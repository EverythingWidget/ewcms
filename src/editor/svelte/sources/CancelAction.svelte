<script>
  import Button from '../controls/Button.svelte';

  let { f, context = {}, half = false } = $props();

  const cancel = () =>
    f.action === 'cancel-source-property' ? context.setAdding?.(false) : context.oncancel?.();
</script>

<div class:is-half={half}>
  <Button onclick={cancel}>Cancel</Button>
</div>
