<script>
  import Button from './Button.svelte';
  import Modal from './Modal.svelte';
  import { argsOf, closeModal } from './modals.svelte.js';
  import Hint from './Hint.svelte';
  import { editorNames } from '../lib/editor-name.js';

  const args = $derived(argsOf('unsavedEdits'));
  const when = (t) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  const pick = (fn) => {
    closeModal('unsavedEdits');
    fn?.();
  };
</script>

<Modal name="unsavedEdits" size="s" title="Unsaved edits from before" forced class="unsaved-edits-modal">
  {#if args}
    <p class="unsaved-edits-modal__msg">
      Edits from {when(args.t)}{args.page ? ` (on ${args.page})` : ''} were never saved:
      {editorNames(args.files)}
    </p>
    <Hint>
      Restore puts them back as unsaved edits (Ctrl+S saves them); Discard throws them away.
    </Hint>
  {/if}
  {#snippet actions()}
    <Button variant="danger" onclick={() => pick(args?.ondiscard)}>Discard</Button>
    <Button variant="primary" onclick={() => pick(args?.onrestore)}>Restore</Button>
  {/snippet}
</Modal>

<style>
  .unsaved-edits-modal__msg {
    margin: 0 0 var(--space-2);
    overflow-wrap: anywhere;
  }
</style>
