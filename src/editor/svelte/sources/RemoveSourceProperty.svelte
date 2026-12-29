<script>
  import Button from '../controls/Button.svelte';
  import ConfirmRow from '../controls/ConfirmRow.svelte';
  import { plural } from '../../lib/format.js';

  let { context = {} } = $props();
</script>

{#if context.prop}
  {#if context.confirmingProp}
    <ConfirmRow
      message={`${plural(context.propUses, 'item')} ${context.propUses === 1 ? 'has' : 'have'} a ${context.prop.label || context.prop.key}. Remove it and its values?`}
      confirmLabel="Remove"
      oncancel={() => context.setConfirming?.(false)}
      onconfirm={context.removeProperty}
    />
  {:else}
    <Button
      variant="danger"
      icon="trash"
      disabled={context.prop.key === context.titleKey}
      title={context.prop.key === context.titleKey ? 'It names each item: it stays' : ''}
      onclick={context.askRemove}>Remove</Button
    >
  {/if}
{/if}
