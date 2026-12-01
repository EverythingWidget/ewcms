<!--
  A field validation error: a Hint (tone error) that opens from height 0 when there is a
  message and closes when it goes (lib/grow.js: the same --dur-base open as a card, clipped
  so only its height animates; nothing jumps). Nothing in the layout when there is no
  error (no reserved gap). Reduced motion: no animation.
    message   the error text (empty: not in the flow)
-->
<script>
  import Hint from './Hint.svelte';
  import { grow } from '../lib/grow.js';

  let { message = '' } = $props();
  const text = $derived(typeof message === 'string' ? message.trim() : '');
</script>

{#if text}
  <div class="error-row" transition:grow>
    <Hint tone="error" flush>{text}</Hint>
  </div>
{/if}

<style lang="scss">
  // flow-root: a child's margin is inside the height grow measures
  .error-row {
    display: flow-root;
    padding-top: var(--space-2);
  }
</style>
