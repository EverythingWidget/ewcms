<script>
  import { tick, untrack } from 'svelte';
  import { editorName } from '../lib/editor-name.js';
  import { argsOf, closeModal } from './modals.svelte.js';
  import Modal from './Modal.svelte';
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import {
    HEADER,
    isParamName,
    isReserved,
    isSlug,
    isTemplate,
    pageFile,
    pageIdOf,
    paramFolder,
    paramsOf,
    sourceIds,
  } from '../../render/files.js';
  import { pageTitle, parentId, pathOfId, titleCase } from '../../render/routes.js';
  import { slugify } from '../../render/helpers.js';
  import { childId, linkPage, shownPath } from '../lib/page-tree.js';
  import SegmentedControl from './SegmentedControl.svelte';
  import Hint from './Hint.svelte';

  let { live, actions } = $props();

  let dialog = $state();
  let level = $state('');
  let kind = $state('page');
  let title = $state('');
  let name = $state('');
  let source = $state('');
  let param = $state('');
  let linked = $state(false);
  let lastLinked = false;
  let busy = $state(false);

  const files = $derived(live.files);
  const ids = $derived(Object.keys(files).map((f) => pageIdOf(f, live.files)).filter(Boolean));
  const sources = $derived(sourceIds(files));
  let nameTyped = $state(false);
  $effect(() => {
    const auto = slugify(title);
    if (!untrack(() => nameTyped)) name = auto;
  });
  const slug = $derived(name || slugify(title));
  const nestedHint = (typed) => {
    const parent = childId(level, typed.split('/').find(Boolean) || '');
    return ids.includes(parent)
      ? `One level at a time: double-click ${shownPath(parent)} in the pages list, then use its +`
      : `One level at a time: add ${shownPath(parent)} first, then double-click it in the list and use its +`;
  };
  const error = $derived(
    !slug
      ? ''
      : slug.includes('/')
        ? nestedHint(slug)
        : !isSlug(slug)
          ? 'Use a-z, 0-9 and dashes'
          : ids.includes(childId(level, slug))
            ? `${pathOfId(childId(level, slug))} already exists`
            : isReserved(level, slug)
              ? `"${slug}" is reserved`
              : '',
  );
  const noPage = $derived(
    isTemplate(level) ? 'A [param] folder holds only another [param] page' : '',
  );
  const noTemplate = $derived(
    !level
      ? 'Not at the top: add it in a page'
      : level === '404'
        ? 'Not in 404'
        : ids.some((i) => isTemplate(i) && parentId(i) === level)
          ? `${shownPath(level)} has its [param] page`
          : '',
  );
  const paramName = $derived(param || 'slug');
  const paramError = $derived(
    !isParamName(paramName)
      ? 'Use a-z first, then a-z, 0-9 and dashes'
      : paramsOf(level).includes(paramName)
        ? `[${paramName}] is in its URL already`
        : '',
  );
  const templatePath = $derived(`${shownPath(level || 'home')}${paramFolder(paramName)}/`);
  const why = $derived(
    kind === 'page'
      ? noPage || (!title.trim() ? 'Type a title first' : !slug ? 'Type a name for its URL' : error)
      : noTemplate || (!source ? 'Add a list in Sources first' : paramError),
  );
  const ready = $derived(
    kind === 'page'
      ? !!slug && !error && !!title.trim() && !noPage
      : !!source && !paramError && !noTemplate,
  );

  async function onopen() {
    const { level: at = '' } = argsOf('addPage') || {};
    level = at;
    linked = lastLinked;
    kind = isTemplate(at) ? 'template' : 'page';
    source = sources[0] || '';
    await tick();
    if (!dialog.contains(document.activeElement) || !document.activeElement.matches('input'))
      dialog.querySelector('input')?.focus();
  }
  function reset() {
    title = name = param = '';
    nameTyped = false;
  }

  function siblingsOf(folder) {
    if (!folder) return [];
    const files = live.files;
    return Object.keys(files)
      .map((f) => pageIdOf(f, files))
      .filter((id) => id && id !== folder && parentId(id) === folder && !isTemplate(id))
      .sort()
      .map((id) => ({
        pid: files[pageFile(id, files)]?.id,
        label: pageTitle(files[pageFile(id, files)]) || titleCase(id.split('/').pop()),
      }));
  }

  async function add(e) {
    e.preventDefault();
    if (!ready || busy) return;
    busy = true;
    lastLinked = linked;
    const res = await actions.pagesOp(
      kind === 'page'
        ? { op: 'add', parent: level, name: slug, title: title.trim() }
        : { op: 'template', parent: level, source, param: paramName },
    );
    busy = false;
    if (!res) return;
    if (kind === 'page' && linked) {
      const pid = live.current(pageFile(res.id, live.files))?.id;
      const parent = level ? live.current(pageFile(level, live.files))?.id : null;
      const nav = linkPage(
        live.current(HEADER) || {},
        pid,
        title.trim(),
        parent,
        siblingsOf(level),
      );
      if (pid) live.store.set(HEADER, '/header', nav.header, { source: 'panel' });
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
  <Hint class="add-page-modal__where">In {shownPath(level || 'home')}</Hint>

  <SegmentedControl
    label="Kind"
    value={kind}
    options={[
      {
        value: 'page',
        text: 'Page',
        disabled: !!noPage,
        title: noPage || 'A page with its own URL',
      },
      {
        value: 'template',
        text: '[param] page',
        disabled: !!noTemplate,
        title: noTemplate || 'One page per item of a source',
      },
    ]}
    onchange={(v) => (kind = v)}
  />

  <div class="add-page-modal__fields">
    {#if kind === 'page'}
      <Field label="Title" wrap>
        <input class="tf__input" bind:value={title} placeholder="My page" />
      </Field>
      <Field label="Name in the URL" wrap>
        {#snippet tip()}The last part of its address, in {shownPath(level || 'home')}. A page inside
          another (/behandelingen/uitstraling/) is added one level at a time: add the parent page
          first, then double-click it in the pages list and use its
          <b>+</b>.{/snippet}
        <input
          class={['tf__input', error && 'is-invalid']}
          spellcheck="false"
          bind:value={name}
          oninput={() => (nameTyped = name !== '')}
          placeholder="my-page"
        />
      </Field>
      <Hint class={['add-page-modal__note', error && 'is-error']}>
        {error || (slug ? pathOfId(childId(level, slug)) : ' ')}
      </Hint>
      <Field label="In the menu" type="boolean" value={linked} onvalue={(v) => (linked = v)} />
    {:else}
      <Field
        label="Source"
        type="select"
        options={sources.map((s) => ({ value: s, label: editorName(s) }))}
        value={source}
        onvalue={(v) => (source = v)}
      />
      <Field label="Param name" wrap>
        <input
          class={['tf__input', paramError && 'is-invalid']}
          spellcheck="false"
          bind:value={param}
          placeholder="slug"
        />
      </Field>
      <Hint class={['add-page-modal__note', paramError && 'is-error']}>
        {paramError || `A page per item of ${source || 'the source'}: ${templatePath}`}
      </Hint>
    {/if}
  </div>

  {#snippet actions()}
    <Button onclick={() => closeModal('addPage')}>Cancel</Button>
    <Button
      type="submit"
      variant="primary"
      icon="plus"
      disabled={!ready || busy}
      title={ready ? 'Add the page' : why}>Add</Button
    >
  {/snippet}
</Modal>

<style lang="scss">
  @use '../styles/mixins' as *;

  :global(dialog.add-page-modal) {
    width: min(400px, calc(100vw - 32px));
  }

  :global(.add-page-modal__where) {
    margin: calc(-1 * var(--space-2)) 0 0;
  }

  .add-page-modal__fields {
    @include stack(var(--space-3));
    align-content: start;
    min-height: 216px;
  }

  :global(.add-page-modal__note) {
    min-height: 16px;
    margin: calc(-1 * var(--space-2)) 0 0;
  }

  :global(.add-page-modal__note.is-error) {
    color: var(--c-danger);
  }
</style>
