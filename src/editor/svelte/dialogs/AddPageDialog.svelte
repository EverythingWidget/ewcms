<script>
  import Input from '../controls/Input.svelte';
  import { tick, untrack } from 'svelte';
  import { closeDialog } from './dialogs.svelte.js';
  import Dialog from './Dialog.svelte';
  import Button from '../controls/Button.svelte';
  import Field from '../fields/Field.svelte';
  import SlugField from '../fields/SlugField.svelte';
  import {
    HEADER,
    LANG_HEADER,
    cleanSlug,
    hasParam,
    isItemSubPage,
    isTemplate,
    parentId,
    sourceIds,
  } from '../../../render/content/files.js';
  import { pageSourceOf } from '../../../render/layout/source.js';
  import { pathOfId } from '../../../render/content/routes.js';
  import { slugify } from '../../../render/helpers.js';
  import { linkPage, menuIds, pageSlugProblem } from '../../lib/pages.js';
  import { newId } from '../../../render/layout/ids.js';

  let { live, actions } = $props();

  let dialog = $state();
  let title = $state('');
  let typed = $state('');
  let source = $state('');
  let linked = $state(false);
  let menuParent = $state('');
  let busy = $state(false);

  const files = $derived(live.files);
  const menuParents = $derived.by(() => {
    const list = live.current(HEADER)?.header;
    const labels = live.current(LANG_HEADER)?.labels || {};
    const tops = (Array.isArray(list) ? list : []).filter((it) => it?.id && !it.items);
    return [
      { value: '', label: 'Top level' },
      ...tops.map((it) => ({
        value: it.id,
        label: labels[it.id] || it.label || it.id,
      })),
    ];
  });
  let slugTyped = $state(false);
  $effect(() => {
    const auto = slugify(title);
    if (!untrack(() => slugTyped)) typed = auto;
  });
  const slug = $derived(cleanSlug(typed));
  const param = $derived(isTemplate(slug));
  const subPage = $derived(isItemSubPage(slug));
  const parentSource = $derived(subPage ? pageSourceOf(files, parentId(slug)) : null);
  const error = $derived(slug ? pageSlugProblem(slug, files) : '');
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
        : subPage && parentSource
          ? `One page per item of ${parentSource}: ${pathOfId(slug)}`
          : pathOfId(slug),
  );

  async function onopen() {
    linked = false;
    menuParent = '';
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
    const res = await actions.pagesOp(
      param ? { op: 'add', slug, source } : { op: 'add', slug, title: title.trim() },
    );
    busy = false;
    if (!res) return;
    if (!hasParam(slug) && linked) {
      const nav = live.current(HEADER) || {};
      const id = newId('mn', menuIds(nav));
      const next = linkPage(nav, res.id, id, menuParent).header;
      live.store.batch(
        () => {
          live.store.set(HEADER, '/header', next, { source: 'panel' });
          if (menuIds({ header: next }).has(id))
            live.store.set(LANG_HEADER, `/labels/${id}`, title.trim(), { source: 'panel' });
        },
        { source: 'panel' },
      );
    }
    closeDialog('addPage');
  }
</script>

<Dialog
  name="addPage"
  size="s"
  title="Add page"
  class="add-page-dialog"
  bind:dialog
  {onopen}
  onclose={reset}
  onsubmit={add}
>
  <div class="add-page-dialog__fields">
    {#if !param}
      <Field label="Title" wrap>
        <Input bind:value={title} placeholder="My page" />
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
    {#if !hasParam(slug)}
      <Field
        label="In the menu"
        type="boolean"
        value={linked}
        hint={linked ? 'Added to the header menu' : 'Not in the menu yet'}
        onvalue={(v) => (linked = v)}
      />
      {#if linked}
        <Field
          label="Menu location"
          type="select"
          options={menuParents}
          value={menuParent}
          onvalue={(v) => (menuParent = v)}
        />
      {/if}
    {/if}
  </div>

  {#snippet actions()}
    <Button onclick={() => closeDialog('addPage')}>Cancel</Button>
    <Button
      type="submit"
      variant="primary"
      icon="plus"
      disabled={!!why || busy}
      title={why || 'Add the page'}>Add</Button
    >
  {/snippet}
</Dialog>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .add-page-dialog__fields {
    @include stack(var(--space-3));
    align-content: start;
    min-height: 216px;
  }
</style>
