<script>
  import Button from './Button.svelte';
  import Modal from './Modal.svelte';
  import { argsOf, closeModal } from './modals.svelte.js';
  import Hint from './Hint.svelte';
  import { editorNames } from '../lib/editor-name.js';

  const args = $derived(argsOf('saveFailed'));
</script>

<Modal name="saveFailed" size="s" title="Not saved" icon="fa-triangle-exclamation" role="alertdialog" class="save-failed-modal">
  {#if args}
    <p class="save-failed-modal__msg">{args.message}</p>
    <Hint>
      Your edits are still here, unsaved{args.files?.length ? ':' : '.'}
      {editorNames(args.files)}
    </Hint>
    <Hint>Fix what it says, then save again (Ctrl+S).</Hint>
  {/if}
  {#snippet actions()}
    <Button variant="primary" onclick={() => closeModal('saveFailed')}>Close</Button>
  {/snippet}
</Modal>

<style>
  .save-failed-modal__msg {
    margin: 0 0 var(--space-2);
    overflow-wrap: anywhere;
  }
</style>
