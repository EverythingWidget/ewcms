<script>
  import Button from '../controls/Button.svelte';
  import Dialog from './Dialog.svelte';
  import { argsOf, closeDialog } from './dialogs.svelte.js';

  const args = $derived(argsOf('missingTranslation'));
  let settled = false;
  const pick = (fn) => {
    if (settled) return;
    settled = true;
    closeDialog('missingTranslation');
    fn?.();
  };
</script>

<Dialog
  name="missingTranslation"
  size="s"
  title="Create the {args?.lang || ''} version"
  class="missing-translation-dialog"
  onclose={() => args?.oncancel?.()}
>
  <p class="missing-translation-dialog__msg">
    This page has no {args?.lang || ''} version. Create it from the current page?
  </p>
  {#snippet actions()}
    <Button onclick={() => pick(args?.oncancel)}>Cancel</Button>
    <Button variant="primary" onclick={() => pick(args?.oncreate)}>Create</Button>
  {/snippet}
</Dialog>

<style>
  .missing-translation-dialog__msg {
    margin: 0;
  }
</style>
