<script>
  // Page settings (slug + SEO) and template settings (name, whole item clickable) in a dialog,
  // opened by the gear on a Pages / Templates row and in the .back-head (openPageSettings({ file, title })).
  import Modal from './Modal.svelte';
  import Field from './Field.svelte';
  import Button from './Button.svelte';
  import SeoSection from './SeoSection.svelte';
  import { argsOf, closeModal } from './modals.svelte.js';
  import { templateIdOf } from '../../render/files.js';
  import { widgetType } from '../../widgets/index.js';
  import { itemSection } from '../../widgets/list/item-grid.js';

  let { live, actions: editor } = $props();

  let dialog = $state();
  const args = $derived(argsOf('pageSettings') || {});
  const file = $derived(args.file || '');
  const template = $derived(!!templateIdOf(file));
  const name = $derived(
    template ? live.current(file)?.name || templateIdOf(file) : args.title || '',
  );
  const tpl = $derived(template ? live.current(file) || null : null);
  const widgets = $derived(
    Array.isArray(itemSection(tpl)?.widgets) ? itemSection(tpl).widgets : [],
  );
  const locksClickable = $derived(widgets.some((w) => widgetType(w?.type)?.clearsClickable));
  const set = (ptr, value) => live.store.set(file, ptr, value, { source: 'panel' });
</script>

<Modal
  name="pageSettings"
  title={template ? `Template settings · ${name}` : `Page settings · ${name}`}
  class="page-settings-modal"
  bind:dialog
>
  {#if template && tpl}
    <Field
      edit={`${file}#/name`}
      label="Name"
      value={tpl.name}
      help="Its name in a List’s Template picker"
      unsaved={live.changed(file, '/name')}
      onvalue={(v) => set('/name', v)}
    />
    <Field
      edit={`${file}#/clickable`}
      label="Whole item clickable"
      type="boolean"
      value={!locksClickable && tpl.clickable !== false}
      disabled={locksClickable}
      help={locksClickable
        ? 'An item that opens can’t also be a link'
        : 'The whole item opens the item’s page.'}
      unsaved={live.changed(file, '/clickable')}
      onvalue={(v) => set('/clickable', v)}
    />
  {:else if file}
    <SeoSection {live} {file} actions={editor} />
  {/if}
  {#snippet actions()}
    <Button onclick={() => closeModal('pageSettings')}>Close</Button>
  {/snippet}
</Modal>

<style lang="scss">
  :global(dialog.page-settings-modal) {
    width: min(540px, calc(100vw - 32px));
  }
</style>
