<script>
  import { ui, closeSectionPopup, showWidget, setMode } from './ui.svelte.js';
  import BackHead from './BackHead.svelte';
  import { openPreviewModal } from './modals.svelte.js';
  import { parentId, pathOfId } from '../../render/routes.js';
  import { crumbsOf, pageIds, titleOf } from '../lib/page-tree.js';
  import { SITE_PARTS } from '../lib/site-parts.js';
  import { TEMPLATES_PANEL } from '../areas.js';
  import { isParam, pageFile, paramsOf, syncedFile, templateFile } from '../../render/files.js';
  import { syncedUsesLabel } from '../lib/page-entries.js';
  import { mainProblem } from '../../render/layout/source.js';
  import { backLabelOf, listUses, originCrumbs, usesLabel } from '../lib/template-origin.js';
  import Hint from './Hint.svelte';

  let { live, actions } = $props();

  const files = $derived(live.files);
  const t = $derived(ui.target);
  const id = $derived(
    t?.kind !== 'page'
      ? null
      : t.template || pageIds(files).find((p) => pathOfId(p) === t.path) || null,
  );
  const crumbs = $derived.by(() => {
    if (!id) return [];
    if (id === 'home') return [{ label: '/', level: '' }];
    const own = id.slice(id.lastIndexOf('/') + 1);
    return [...crumbsOf(parentId(id)), { label: `${own}/`, level: null }];
  });
  const isSynced = $derived(t?.kind === 'synced');
  const title = $derived(
    isSynced
      ? files[syncedFile(t.id)]?.name || t.title
      : id && !t.template
        ? titleOf(files, id)
        : t?.title || '',
  );
  const sub = $derived(
    t?.kind === 'item-template'
      ? 'Templates'
      : isSynced
        ? 'Synced section'
        : (SITE_PARTS.find((p) => p.id === t?.id)?.sub ?? ''),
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
  const backLabel = $derived(
    isItemTemplate ? backLabelOf(ui.originStack, nameOf) : isSynced ? 'Done' : 'Back to pages',
  );
  const back = () =>
    ((origins.length || (isSynced && ui.originStack.length)) && actions.returnToOrigin?.()) ||
    list();

  const backTo = () => {
    const at = ui.pagesWin.folder;
    if (!id || id === 'home') return id ? '' : at;
    return at === id || at === parentId(id) ? at : parentId(id);
  };
  function list(level = backTo()) {
    if (isItemTemplate) return actions.setPanel(TEMPLATES_PANEL);
    ui.pagesWin = { folder: level };
    if (ui.panel !== 'pages') actions.setPanel('pages');
    setMode('browse');
  }

  const template = $derived(!!t?.template);
  const isParamCrumb = (c) => isParam(c.label.replace(/\/$/, ''));
  const route = $derived(template ? live.routeOf(ui.path) : null);
  const values = $derived(template ? paramsOf(id).map((p) => route?.params?.[p] ?? `[${p}]`) : []);
  const problem = $derived(template ? mainProblem(live.content, id) : null);
  const entry = () => ui.pages.find((e) => e.template === id);
  function toMain() {
    const main = live.get(pageFile(id, live.files), '/main');
    if (ui.panel !== 'pages') actions.setPanel('pages');
    setMode('edit');
    closeSectionPopup();
    const has = problem?.kind !== 'none';
    showWidget(has ? main : null, has);
    ui.focusParam = has ? { widget: main, param: problem?.param ?? '' } : null;
  }
</script>

<div class="ph">
  <BackHead {backLabel} backTitle={backLabel} {title} {uses} onback={back}>
    {#if origins.length}
      <nav class="ph__path" aria-label="Where you came from">
        {#each origins as c, i (c.at)}
          {#if i}<span class="ph__sep ph__sep--crumb" aria-hidden="true">›</span>{/if}<span
            class="ph__crumb ph__crumb--origin">{c.label}</span
          >
        {/each}
      </nav>
    {:else if crumbs.length}
      <nav class="ph__path" aria-label="Where it is">
        {#each crumbs as c, i (i)}
          {#if c.level === null}
            <span
              class={['ph__crumb', 'is-current', isParamCrumb(c) && 'is-param']}
              aria-current="page">{c.label}</span
            >
          {:else}
            <button
              type="button"
              class={['ph__crumb', isParamCrumb(c) && 'is-param']}
              onclick={() => list(c.level)}>{c.label}</button
            >
          {/if}
        {/each}
      </nav>
    {:else if sub}
      <span class="ph__sub">{sub}</span>
    {/if}
  </BackHead>
  {#if template}
    <button
      type="button"
      class="ph__preview"
      title="The page every tab and the preview show: pick another"
      aria-haspopup="dialog"
      onclick={() => openPreviewModal({ id, onpick: (path) => actions.pickTarget(entry(), path) })}
    >
      <span class="ph__label">Preview</span>
      {#each values as v, i (i)}{#if i}<span class="ph__sep">/</span>{/if}<span class="ph__val"
          >{v}</span
        >{/each}
      <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
    </button>
  {/if}
  {#if problem}
    <Hint flush tone="warn" class="ph__problem">
      <button
        type="button"
        title={problem.kind === 'none' ? 'Show the sections' : 'Open the main widget'}
        onclick={toMain}>{problem.message}</button
      >
    </Hint>
  {/if}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .ph {
    @include stack(0);
    flex: none;
    padding: var(--space-3) var(--space-3) var(--space-2);
  }

  .ph__sub {
    @include ellipsis;
    color: var(--c-text-muted);
  }

  .ph__path {
    @include row(0);
    overflow: hidden;
    font-size: var(--fs-base);
    line-height: 20px;
  }

  .ph__crumb {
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

    &.is-current {
      flex: none;
      color: var(--c-text-muted);
      cursor: default;
      text-decoration: none;
    }

    &.is-param {
      color: var(--c-widget-accent);
    }
  }

  .ph__preview {
    @include row(var(--space-2));
    align-self: start;
    max-width: 100%;
    height: 24px;
    margin-top: var(--space-1);
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--c-text);
    font: inherit;
    font-size: var(--fs-base);
    cursor: pointer;

    &:hover .ph__val {
      text-decoration: underline;
    }

    &:focus-visible {
      @include focus-ring;
    }

    i {
      flex: none;
      color: var(--c-text-muted);
      font-size: var(--fs-2xs);
    }
  }

  .ph__label {
    @include muted;
    flex: none;
    font-size: var(--fs-xs);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .ph__val {
    @include ellipsis;
    color: var(--c-widget-accent);
  }

  .ph__sep {
    color: var(--c-text-faint);
  }

  .ph__sep--crumb {
    flex: none;
    margin: 0 var(--space-1);
  }

  .ph__crumb--origin {
    cursor: default;

    &:hover {
      text-decoration: none;
    }
  }

  :global(.ph__problem) {
    margin: var(--space-1) 0 0;
  }
</style>
