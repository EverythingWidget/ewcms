<!--
  The item selector of a [param] page's Preview line (PageHead.svelte): which of its pages the
  preview, and every tab with it, shows. One step per param of its address, in order
  ([person], then [year]): each lists the values its pages have, only those under the ones
  picked before it (a nested page's [year] step: that person's years). A step with none says
  why (Nothing found, and its reason). The crumbs and Back go back a step; the last step's pick
  shows that page (onpick(path)). Remembered per page by main.js (ui.previewAt), never saved.
  Mounted once in App.svelte; the Preview line opens it with openPreviewModal({ id, onpick })
  (modals.svelte.js).
    live   reactive store (its routes, unbuilt ones included: live.svelte.js)
    id     the [param] page ("photography/people/[person]/[year]")
  The path the preview shows (ui.path) has its row selected.
-->
<script>
  import { closeOnOutsideClick } from '../lib/modal.js';
  import { tick } from 'svelte';
  import ExplorerHead from './ExplorerHead.svelte';
  import ListItemRow from './ListItemRow.svelte';
  import { plural } from '../lib/format.js';
  import { isParam, paramsOf } from '../../render/files.js';
  import { mainProblem } from '../../render/layout/source.js';
  import { ui } from './ui.svelte.js';
  import { argsOf, closeModal, modal } from './modals.svelte.js';
  import Hint from './Hint.svelte';

  let { live } = $props();

  const id = $derived(argsOf('previewModal')?.id || '');
  const path = $derived(ui.path);

  let dialog = $state();
  let picks = $state([]); // the values picked in the steps before this one
  let query = $state('');

  const params = $derived(paramsOf(id));
  // the [param] page of each step: "people/[person]", then "people/[person]/[year]"
  const levels = $derived.by(() => {
    const parts = id.split('/');
    return parts.flatMap((s, i) => (isParam(s) ? [parts.slice(0, i + 1).join('/')] : []));
  });
  const step = $derived(Math.min(picks.length, params.length - 1));
  const param = $derived(params[step]);
  const last = $derived(step === params.length - 1);
  const shown = $derived(live.routeOf(path));

  // the pages of this step's level, under the values picked before it; one row per value
  const under = (r) => params.slice(0, step).every((p, i) => r.params?.[p] === picks[i]);
  const all = $derived(live.routes.filter((r) => r.id === levels[step] && r.params?.[param]));
  const rows = $derived.by(() => {
    const mine = all.filter(under);
    const first = mine.filter(
      (r, i) => mine.findIndex((o) => o.params[param] === r.params[param]) === i,
    );
    const q = query.trim().toLowerCase();
    return first.filter(
      (r) => !q || r.params[param].includes(q) || String(r.name).toLowerCase().includes(q),
    );
  });
  const total = $derived(new Set(all.map((r) => r.params[param])).size);
  const found = $derived(new Set(all.filter(under).map((r) => r.params[param])).size);
  // nothing in this step: why
  const why = $derived.by(() => {
    const problem = mainProblem(live.content, levels[step]);
    if (problem) return problem.message;
    if (query.trim()) return 'Nothing matches the search.';
    if (step) return `No [${param}] for ${picks.at(-1)}: no item of its source matches it.`;
    return 'Its source has no items for it yet.';
  });

  const isShown = (r) =>
    !!shown?.params && params.slice(0, step + 1).every((p) => shown.params[p] === r.params[p]);

  async function focus() {
    await tick();
    (dialog.querySelector('.lirow.is-sel .lirow__main') || dialog.querySelector('.preview-search'))?.focus();
  }
  /** Shown: on its first step. */
  function onopen() {
    picks = [];
    query = '';
    focus();
  }
  function back(to = step - 1) {
    picks = picks.slice(0, Math.max(0, to));
    query = '';
    focus();
  }
  function pick(r) {
    if (!last) {
      picks = [...picks, r.params[param]];
      query = '';
      return focus();
    }
    const { onpick } = argsOf('previewModal');
    closeModal('previewModal');
    onpick(r.path);
  }
</script>

<dialog
  class="modal__box preview-modal"
  aria-label="Preview item"
  bind:this={dialog}
  {@attach closeOnOutsideClick}
  {@attach modal('previewModal', { onopen })}
>
  {#if id}
    <ExplorerHead
      title="Preview item"
      icon="fa-database"
      crumbs={[
        ...picks.slice(0, step).map((v, i) => ({
          label: `[${params[i]}] ${v}`,
          onclick: () => back(i),
        })),
        { label: `[${param}]` },
      ]}
      sep="/"
      back={step ? 'Back a step' : ''}
      onback={() => back()}
      onclose={() => closeModal('previewModal')}
    />
    <div class="preview-body">
      <input
        class="tf__input preview-search"
        type="search"
        placeholder="Search items"
        aria-label="Search"
        bind:value={query}
      />
      {#if step}
        <Hint flush class="preview-hint">
          <i class="fa-solid fa-filter" aria-hidden="true"></i>
          Only under [{params[step - 1]}] {picks[step - 1]} · {found} of {total}
        </Hint>
      {/if}
      <div class="preview-list">
        {#each rows as r, i (r.path)}
          <ListItemRow
            tone="modal"
            lead={String(i + 1).padStart(2, '0')}
            name={r.params[param]}
            meta={last
              ? `${r.name} · ${plural(r.count ?? 0, 'item')}${r.unbuilt ? ' · not built' : ''}`
              : plural(r.count ?? 0, 'item')}
            selected={isShown(r)}
            go={!last}
            onclick={() => pick(r)}
          />
        {:else}
          <p class="preview-none">
            <strong>Nothing found</strong>
            <span>{why}</span>
          </p>
        {/each}
      </div>
    </div>
  {/if}
</dialog>

<style lang="scss">
  @use '../styles/mixins' as *;

  dialog.preview-modal {
    width: min(420px, 92vw);
    max-height: min(560px, calc(100vh - 64px));
    padding: 0;
    overflow: hidden;

    &[open] {
      display: flex;
      flex-direction: column;
    }
  }

  .preview-body {
    @include stack(var(--space-3));
    min-height: 0;
    padding: var(--space-4) var(--space-3);
  }

  .preview-search {
    box-sizing: border-box;
    width: 100%;
    height: var(--size-control);
  }

  // filtered by the step before: the param color
  :global(.preview-hint) {
    @include row(var(--space-1));
    color: var(--c-widget-accent);

    i {
      font-size: var(--fs-2xs);
    }
  }

  .preview-list {
    @include stack(var(--space-1));
    overflow: auto;
  }

  .preview-none {
    @include stack(var(--space-1));
    @include muted;
    margin: 0;
    padding: var(--space-2);
    font-size: var(--fs-sm);

    strong {
      color: var(--c-text);
      font-weight: 500;
    }
  }
</style>
