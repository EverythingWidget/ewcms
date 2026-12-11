<script>
  import Button from '../controls/Button.svelte';
  import Dialog from './Dialog.svelte';
  import { argsOf, closeDialog } from './dialogs.svelte.js';
  import Hint from '../controls/Hint.svelte';
  import { editorNames } from '../../lib/editor-name.js';

  const args = $derived(argsOf('saveFailed'));
</script>

<Dialog name="saveFailed" size="s" title="Not saved" icon="fa-triangle-exclamation" role="alertdialog" class="save-failed-dialog">
  {#if args}
    <p class="save-failed-dialog__msg">{args.message}</p>
    <Hint>
      Your edits are still here, unsaved{args.files?.length ? ':' : '.'}
      {editorNames(args.files)}
    </Hint>
    <Hint>Fix what it says, then save again (Ctrl+S).</Hint>
  {/if}
  {#snippet actions()}
    <Button variant="primary" onclick={() => closeDialog('saveFailed')}>Close</Button>
  {/snippet}
</Dialog>

<style>
  .save-failed-dialog__msg {
    margin: 0;
    overflow-wrap: anywhere;
  }
</style>
