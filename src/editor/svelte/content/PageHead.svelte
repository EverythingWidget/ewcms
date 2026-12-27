<script>
  import { ui, closeSectionPopup, showWidget, setMode } from '../state/ui.svelte.js';
  import BackHead from '../shell/BackHead.svelte';
  import { openPageSettings } from '../dialogs/dialogs.svelte.js';
  import Button from '../controls/Button.svelte';
  import { pathOfId } from '../../../render/content/routes.js';
  import { titleOf } from '../../lib/pages.js';
  import { tableOf } from '../../../render/content/route-table.js';
  import { EDIT_PANEL, TEMPLATES_PANEL, areaOf } from '../../areas.js';
  import {
    pageFileOf,
    paramsOf,
    slugOfPage,
    syncedFile,
    templateFile,
  } from '../../../render/content/files.js';
  import { syncedUsesLabel } from '../../lib/page-entries.js';
  import { mainProblem } from '../../../render/layout/source.js';
  import { backLabelOf, listUses, originCrumbs, usesLabel } from '../../lib/template-origin.js';
  import Hint from '../controls/Hint.svelte';
  import Select from '../controls/Select.svelte';

  let { live, actions } = $props();

  const files = $derived(live.files);
  const t = $derived(ui.target);
  const pid = $derived(t?.kind === 'page' ? (t.pid ?? null) : null);
  const slug = $derived((pid && tableOf(files).keyOf.get(pid)) || null);
  const path = $derived(slug ? pathOfId(slugOfPage(files, pid)) : '');
  const isSynced = $derived(t?.kind === 'synced');
  const title = $derived(
    isSynced
      ? files[syncedFile(t.id)]?.name || t.title
      : slug && !t.template
        ? titleOf(files, slug)
        : t?.title || '',
  );
  const sub = $derived(
    t?.kind === 'item-template'
      ? 'Templates'
      : isSynced
        ? 'Synced section'
        : (areaOf(t?.id)?.subtitle() ?? ''),
  );

  const isItemTemplate = $derived(t?.kind === 'item-template');
  const nameOf = (tid) => files[templateFile(tid)]?.name || '';
  const origins = $derived(isItemTemplate ? originCrumbs(ui.originStack, nameOf) : []);
  const uses = $derived(
    isItemTemplate
      ? usesLabel(listUses(files, t.id))
      : isSynced
        ? syncedUsesLabel(
            ui.pages.find((p) => p.kind === 'synced' && p.id === t.id)?.uses.length ?? 0,
          )
        : '',
  );
  const isPart = $derived(t?.kind === 'part');
  const isPage = $derived(t?.kind === 'page');
  const editingFrom = $derived(!!ui.editFrom && isPage);
  const backLabel = $derived(
    editingFrom
      ? 'Done'
      : isItemTemplate
        ? backLabelOf(ui.originStack, nameOf)
        : isSynced
          ? 'Done'
          : isPart
            ? 'Back to areas'
            : 'Back to pages',
  );
  const back = () => {
    if (editingFrom) return ui.doneFrom?.();
    if ((origins.length || (isSynced && ui.originStack.length)) && actions.returnToOrigin?.()) return;
    list();
  };

  function list() {
    if (isItemTemplate) return actions.setPanel(TEMPLATES_PANEL);
    if (isPart) return actions.setPanel('areas');
    if (ui.panel !== EDIT_PANEL) actions.setPanel(EDIT_PANEL);
    setMode('browse');
  }

  const template = $derived(!!t?.template);
  const route = $derived(template ? live.routeOf(ui.path) : null);
  const values = $derived(
    template ? paramsOf(slug).map((p) => route?.params?.[p] ?? `[${p}]`) : [],
  );
  const problem = $derived(template ? mainProblem(live.content, slug) : null);
  const previewOptions = $derived(
    template
      ? live.routes
          .filter((r) => r.id === slug && r.path)
          .map((r) => ({ value: r.path, label: paramsOf(slug).map((p) => r.params?.[p] ?? '').join(' / ') }))
      : [],
  );
  const entry = () => ui.pages.find((e) => e.template === pid);
  function toMain() {
    const main = live.get(pageFileOf(pid), '/main');
    if (ui.panel !== EDIT_PANEL) actions.setPanel(EDIT_PANEL);
    setMode('edit');
    closeSectionPopup();
    const has = problem?.kind !== 'none';
    showWidget(has ? main : null, has);
    ui.focusParam = has ? { widget: main, param: problem?.param ?? '' } : null;
  }
</script>

<div class="page-head">
  <BackHead {backLabel} backTitle={backLabel} {title} {uses} onback={isPage && !editingFrom ? undefined : back}>
    {#if origins.length}
      <nav class="page-head__path" aria-label="Where you came from">
        {#each origins as c, i (c.at)}
          {#if i}<span class="page-head__sep page-head__sep--crumb" aria-hidden="true">›</span>{/if}<span
            class="page-head__crumb page-head__crumb--origin">{c.label}</span
          >
        {/each}
      </nav>
    {:else if path}
      <span class="page-head__slug" title="Its slug: change it in page settings">{path}</span>
    {:else if sub}
      <span class="page-head__sub">{sub}</span>
    {/if}
    {#snippet trailing()}
      {#if pid || isItemTemplate}
        <Button
          icon="gear"
          aria-label={isItemTemplate ? 'Template settings' : 'Page settings'}
          title={isItemTemplate ? 'Template settings' : 'Page settings'}
          aria-haspopup="dialog"
          onclick={() =>
            openPageSettings(
              isItemTemplate ? { file: templateFile(t.id) } : { file: pageFileOf(pid), title },
            )}
        />
      {/if}
    {/snippet}
  </BackHead>
  {#if template}
    <div class="page-head__preview">
      <span class="page-head__label" id="page-head-preview-label">Preview</span>
      <Select
        compact
        search="Find an item"
        aria-label="Preview item"
        placeholder={values.join(' / ')}
        options={previewOptions}
        value={route?.path}
        onchange={(path) => actions.pickTarget(entry(), path)}
      />
    </div>
  {/if}
  {#if problem}
    <Hint flush tone="warn" class="page-head__problem">
      <button
        type="button"
        title={problem.kind === 'none' ? 'Show the sections' : 'Open the main widget'}
        onclick={toMain}>{problem.message}</button
      >
    </Hint>
  {/if}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .page-head {
    @include stack(var(--space-1));
    flex: none;
    padding: var(--space-3) var(--space-3) var(--space-2);
  }

  .page-head__sub {
    @include ellipsis;
    color: var(--c-text-quiet);
  }

  .page-head__path {
    @include row(0);
    overflow: hidden;
    font-size: var(--fs-base);
    line-height: var(--lh-20);
  }

  .page-head__crumb {
    @include ellipsis;
    flex: 0 1 auto;
    min-width: 2ch;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--c-page-accent);
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:hover {
      text-decoration: underline;
    }

    &:focus-visible {
      @include focus-ring;
    }

    &:first-child {
      flex: none;
      min-width: 0;
    }
  }

  .page-head__slug {
    @include ellipsis;
    color: var(--c-text-quiet);
    font-size: var(--fs-base);
    line-height: var(--lh-20);
  }

  .page-head__preview {
    @include row(var(--space-2));
    align-self: start;
    max-width: 100%;
  }

  .page-head__label {
    @include muted;
    flex: none;
    @include label-caps;
  }

  .page-head__sep {
    color: var(--c-text-faint);
  }

  .page-head__sep--crumb {
    flex: none;
    margin: 0 var(--space-1);
  }

  .page-head__crumb--origin {
    cursor: default;

    &:hover {
      text-decoration: none;
    }
  }

</style>
