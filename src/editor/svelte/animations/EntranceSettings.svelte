<script>
  import Button from '../controls/Button.svelte';

  let { context = {} } = $props();
</script>

<Button variant="link" onclick={context.onsettings}>Page entrance settings</Button>
