<script>
  import Input from '../controls/Input.svelte';
  import { tick } from 'svelte';
  import Dialog from './Dialog.svelte';
  import Field from '../fields/Field.svelte';
  import Button from '../controls/Button.svelte';
  import Hint from '../controls/Hint.svelte';
  import { argsOf, closeDialog } from './dialogs.svelte.js';
  import { toast } from '../state/toasts.svelte.js';
  import { syncedOp } from '../../lib/source.js';
  import { makeSynced, syncedDocOf } from '../../overlay/layout-ops.js';

  let { live } = $props();

  let dialog = $state();
  let name = $state('');
  let busy = $state(false);
  const args = $derived(argsOf('makeSynced'));

  async function onopen() {
    name = '';
    await tick();
    dialog?.querySelector('input')?.focus();
  }

  async function make() {
    const clean = name.trim();
    if (!clean || busy || !args) return;
    busy = true;
    try {
      const { file, at } = args;
      const res = await syncedOp({ op: 'add', data: syncedDocOf(live.store, file, at, clean) });
      live.store.files({ [res.file]: res.data });
      makeSynced(live.store, file, at, res.id);
      live.store.seal();
      closeDialog('makeSynced');
      toast(`Synced section “${clean}” made`, { kind: 'ok' });
    } catch (err) {
      toast(err.message, { kind: 'error', timeout: 0 });
    }
    busy = false;
  }
</script>

<Dialog
  name="makeSynced"
  size="s"
  title="Make synced"
  class="make-synced-dialog"
  bind:dialog
  {onopen}
  onsubmit={make}
>
  <Field label="Name" wrap>
    <Input bind:value={name} placeholder="Closing band" />
  </Field>
  <Hint flush>Shown on this page in its place; add it to other pages with Add section.</Hint>
  {#snippet actions()}
    <Button onclick={() => closeDialog('makeSynced')}>Cancel</Button>
    <Button type="submit" variant="primary" icon="link" disabled={!name.trim() || busy}
      >Make synced</Button
    >
  {/snippet}
</Dialog>
