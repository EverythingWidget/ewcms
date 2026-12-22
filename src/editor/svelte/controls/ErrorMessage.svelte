<script>
  import Hint from './Hint.svelte';
  import { grow } from '../../lib/grow.js';

  let { message = '' } = $props();
  const text = $derived(typeof message === 'string' ? message.trim() : '');
</script>

{#if text}
  <div class="error-message" transition:grow>
    <Hint tone="error" flush>{text}</Hint>
  </div>
{/if}

<style lang="scss">
  .error-message {
    display: flow-root;
    padding-top: var(--space-2);
  }
</style>
