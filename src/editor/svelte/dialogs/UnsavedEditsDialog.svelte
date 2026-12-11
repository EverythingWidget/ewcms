<script>
  import Button from '../controls/Button.svelte';
  import Dialog from './Dialog.svelte';
  import { argsOf, closeDialog } from './dialogs.svelte.js';
  import Hint from '../controls/Hint.svelte';
  import { editorNames } from '../../lib/editor-name.js';

  const args = $derived(argsOf('unsavedEdits'));
  const when = (t) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  const pick = (fn) => {
    closeDialog('unsavedEdits');
    fn?.();
  };
</script>

<Dialog name="unsavedEdits" size="s" title="Unsaved edits from before" forced class="unsaved-edits-dialog">
  {#if args}
    <p class="unsaved-edits-dialog__msg">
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
</Dialog>

<style>
  .unsaved-edits-dialog__msg {
    margin: 0;
    overflow-wrap: anywhere;
  }
</style>
