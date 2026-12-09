<!--
  Make synced (a section's ⋯ › Make synced…, SectionToolbar.svelte; openMakeSynced({ file, at })
  in modals.svelte.js): asks for the synced section's name, in the small dialog Add page uses
  (Modal.svelte) with one Field. Make synced writes the synced section's file (POST
  /__editor/synced, Save never creates files) and turns the page's section into a reference to it
  in its place, one undo step on the page (layout-ops.js makeSynced).
-->
<script>
  import { tick } from 'svelte';
  import Modal from './Modal.svelte';
  import Field from './Field.svelte';
  import Button from './Button.svelte';
  import Hint from './Hint.svelte';
  import { argsOf, closeModal } from './modals.svelte.js';
  import { toast } from './toasts.svelte.js';
  import { syncedOp } from '../source.js';
  import { makeSynced, syncedDocOf } from '../layout-ops.js';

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
      closeModal('makeSynced');
      toast(`Synced section “${clean}” made`, { kind: 'ok' });
    } catch (err) {
      toast(err.message, { kind: 'error', timeout: 0 });
    }
    busy = false;
  }
</script>

<Modal
  name="makeSynced"
  title="Make synced"
  class="make-synced-modal"
  bind:dialog
  {onopen}
  onsubmit={make}
>
  <Field label="Name" wrap>
    <input class="tf__input" bind:value={name} placeholder="Closing band" />
  </Field>
  <Hint flush>Shown on this page in its place; add it to other pages with Add section.</Hint>
  {#snippet actions()}
    <Button onclick={() => closeModal('makeSynced')}>Cancel</Button>
    <Button type="submit" variant="primary" icon="link" disabled={!name.trim() || busy}
      >Make synced</Button
    >
  {/snippet}
</Modal>

<style lang="scss">
  :global(dialog.make-synced-modal) {
    width: min(400px, calc(100vw - 32px));
  }
</style>
