<script>
  import Button from '../controls/Button.svelte';

  let { context = {} } = $props();

  const entry = $derived(context.openEntry);
  const show = $derived(!!entry?.page && context.routeOfEntry?.(entry)?.path !== '/');
  const why = $derived(show ? context.homeBlock?.(entry) : '');
</script>

{#if show}
  <div class="set-home">
    <Button
      icon="house"
      disabled={!!why || context.homing}
      title={why || 'Make its page the home page: its URL redirects to /'}
      onclick={() => context.setHome?.(entry)}>Set as home page</Button
    >
  </div>
{/if}

<style>
  .set-home {
    display: flex;
  }
</style>
