<script>
  import Button from './Button.svelte';
  import { argsOf, closeModal, modal } from './modals.svelte.js';
  import Hint from './Hint.svelte';
  import { editorNames } from '../lib/editor-name.js';

  const args = $derived(argsOf('saveFailed'));
</script>

<dialog
  class="modal__box save-failed-modal"
  role="alertdialog"
  aria-labelledby="save-failed-title"
  {@attach modal('saveFailed')}
>
  {#if args}
    <h3 class="modal__title" id="save-failed-title">
      <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> Not saved
    </h3>
    <p class="save-failed-modal__msg">{args.message}</p>
    <Hint>
      Your edits are still here, unsaved{args.files?.length ? ':' : '.'}
      {editorNames(args.files)}
    </Hint>
    <Hint>Fix what it says, then save again (Ctrl+S).</Hint>
    <footer class="modal__actions">
      <Button variant="primary" onclick={() => closeModal('saveFailed')}>Close</Button>
    </footer>
  {/if}
</dialog>

<style>
  .save-failed-modal {
    max-width: 440px;
  }

  .save-failed-modal__msg {
    overflow-wrap: anywhere;
  }

  .save-failed-modal__msg {
    margin: 0 0 var(--space-2);
  }
</style>
