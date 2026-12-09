<script>
  import { tick, untrack } from 'svelte';
  import { closeModal } from './modals.svelte.js';
  import Modal from './Modal.svelte';
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import SlugField from './SlugField.svelte';
  import {
    HEADER,
    cleanSlug,
    isTemplate,
    pageFile,
    slugProblem,
    sourceIds,
  } from '../../render/files.js';
  import { pathOfId } from '../../render/routes.js';
  import { slugify } from '../../render/helpers.js';
  import { linkPage, pageIds } from '../lib/pages.js';

  let { live, actions } = $props();

  let dialog = $state();
  let title = $state('');
  let typed = $state('');
  let source = $state('');
  let linked = $state(false);
  let lastLinked = false;
  let busy = $state(false);

  const files = $derived(live.files);
  let slugTyped = $state(false);
  $effect(() => {
    const auto = slugify(title);
    if (!untrack(() => slugTyped)) typed = auto;
  });
  const slug = $derived(cleanSlug(typed));
  const param = $derived(isTemplate(slug));
  const error = $derived(slug ? slugProblem(slug, pageIds(files)) : '');
  const why = $derived(
    !param && !title.trim()
      ? 'Type a title first'
      : !slug
        ? 'Type its slug'
        : error || (param && !source ? 'Add a list in Sources first' : ''),
  );
  const note = $derived(
    !slug
      ? ''
      : param
        ? `One page per item of ${source || 'its source'}: ${pathOfId(slug)}`
        : pathOfId(slug),
  );

  async function onopen() {
    linked = lastLinked;
    source = sourceIds(files)[0] || '';
    await tick();
    if (!dialog.contains(document.activeElement) || !document.activeElement.matches('input'))
      dialog.querySelector('input')?.focus();
  }
  function reset() {
    title = typed = '';
    slugTyped = false;
  }

  async function add(e) {
    e.preventDefault();
    if (why || busy) return;
    busy = true;
    lastLinked = linked;
    const res = await actions.pagesOp(
      param ? { op: 'add', slug, source } : { op: 'add', slug, title: title.trim() },
    );
    busy = false;
    if (!res) return;
    if (!param && linked) {
      const pid = live.current(pageFile(res.id, live.files))?.id;
      if (pid)
        live.store.set(
          HEADER,
          '/header',
          linkPage(live.current(HEADER) || {}, pid, title.trim()).header,
          {
            source: 'panel',
          },
        );
    }
    closeModal('addPage');
  }
</script>

<Modal
  name="addPage"
  title="Add page"
  class="add-page-modal"
  bind:dialog
  {onopen}
  onclose={reset}
  onsubmit={add}
>
  <div class="add-page-modal__fields">
    {#if !param}
      <Field label="Title" wrap>
        <input class="tf__input" bind:value={title} placeholder="My page" />
      </Field>
    {/if}
    <SlugField
      {files}
      value={typed}
      onvalue={(v) => ((typed = v), (slugTyped = v !== ''))}
      {source}
      onsource={(v) => (source = v)}
      {error}
      {note}
    />
    {#if !param}
      <Field label="In the menu" type="boolean" value={linked} onvalue={(v) => (linked = v)} />
    {/if}
  </div>

  {#snippet actions()}
    <Button onclick={() => closeModal('addPage')}>Cancel</Button>
    <Button
      type="submit"
      variant="primary"
      icon="plus"
      disabled={!!why || busy}
      title={why || 'Add the page'}>Add</Button
    >
  {/snippet}
</Modal>

<style lang="scss">
  @use '../styles/mixins' as *;

  :global(dialog.add-page-modal) {
    width: min(400px, calc(100vw - 32px));
  }

  .add-page-modal__fields {
    @include stack(var(--space-3));
    align-content: start;
    min-height: 216px;
  }
</style>
