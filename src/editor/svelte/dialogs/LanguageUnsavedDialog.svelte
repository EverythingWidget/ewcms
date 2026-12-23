<script>
  import Button from '../controls/Button.svelte';
  import Dialog from './Dialog.svelte';
  import { argsOf, closeDialog } from './dialogs.svelte.js';

  const args = $derived(argsOf('switchUnsaved'));
  let settled = false;
  const pick = (fn) => {
    if (settled) return;
    settled = true;
    closeDialog('switchUnsaved');
    fn?.();
  };
</script>

<Dialog
  name="switchUnsaved"
  size="s"
  title="Unsaved edits"
  class="language-unsaved-dialog"
  onclose={() => args?.oncancel?.()}
>
  <p class="language-unsaved-dialog__msg">Save or discard unsaved edits before switching language.</p>
  {#snippet actions()}
    <Button onclick={() => pick(args?.oncancel)}>Cancel</Button>
    <Button variant="danger" onclick={() => pick(args?.ondiscard)}>Discard</Button>
    <Button variant="primary" onclick={() => pick(args?.onsave)}>Save</Button>
  {/snippet}
</Dialog>

<style>
  .language-unsaved-dialog__msg {
    margin: 0;
  }
</style>
