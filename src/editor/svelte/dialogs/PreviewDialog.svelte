<script>
  import Input from '../controls/Input.svelte';
  import { tick } from 'svelte';
  import Dialog from './Dialog.svelte';
  import ListItem from '../controls/ListItem.svelte';
  import { plural } from '../../lib/format.js';
  import { isParam, paramsOf } from '../../../render/content/files.js';
  import { mainProblem } from '../../../render/layout/source.js';
  import { ui } from '../state/ui.svelte.js';
  import { argsOf, closeDialog } from './dialogs.svelte.js';
  import Hint from '../controls/Hint.svelte';

  let { live } = $props();

  const id = $derived(argsOf('previewDialog')?.id || '');
  const path = $derived(ui.path);

  let dialog = $state();
  let picks = $state([]);
  let query = $state('');

  const params = $derived(paramsOf(id));
  const levels = $derived.by(() => {
    const parts = id.split('/');
    return parts.flatMap((s, i) => (isParam(s) ? [parts.slice(0, i + 1).join('/')] : []));
  });
  const step = $derived(Math.min(picks.length, params.length - 1));
  const param = $derived(params[step]);
  const last = $derived(step === params.length - 1);
  const shown = $derived(live.routeOf(path));

  const under = (r) => params.slice(0, step).every((p, i) => r.params?.[p] === picks[i]);
  const all = $derived(live.routes.filter((r) => r.id === levels[step] && r.params?.[param]));
  const listItems = $derived.by(() => {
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
  const why = $derived.by(() => {
    const problem = mainProblem(live.content, levels[step]);
    if (problem) return problem.message;
    if (query.trim()) return 'Nothing found.';
    if (step) return `No [${param}] for ${picks.at(-1)}: no item of its source matches it.`;
    return 'Its source has no items for it yet.';
  });

  const isShown = (r) =>
    !!shown?.params && params.slice(0, step + 1).every((p) => shown.params[p] === r.params[p]);

  async function focus() {
    await tick();
    (
      dialog.querySelector('.list-item.is-selected .list-item__main') ||
      dialog.querySelector('.preview-dialog__search')
    )?.focus();
  }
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
    const { onpick } = argsOf('previewDialog');
    closeDialog('previewDialog');
    onpick(r.path);
  }
</script>

<Dialog
  name="previewDialog"
  size="s"
  class="preview-dialog"
  flush
  bind:dialog
  {onopen}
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
>
  {#if id}
    <div class="preview-dialog__body">
      <Input
        class="preview-dialog__search"
        type="search"
        placeholder="Search items"
        aria-label="Search"
        bind:value={query}
      />
      {#if step}
        <Hint
          flush
          class="preview-dialog__hint"
          --hint-color="var(--c-widget-accent)"
          --hint-gap="var(--space-1)"
        >
          <i class="fa-solid fa-filter preview-dialog__filter" aria-hidden="true"></i>
          Only under [{params[step - 1]}] {picks[step - 1]} · {found} of {total}
        </Hint>
      {/if}
      <div class="preview-dialog__list">
        {#each listItems as r, i (r.path)}
          <ListItem
            tone="dialog"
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
          <p class="preview-dialog__none">
            <strong>Nothing found</strong>
            <span>{why}</span>
          </p>
        {/each}
      </div>
    </div>
  {/if}
</Dialog>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .preview-dialog__body {
    @include stack(var(--space-3));
    min-height: 0;
    padding: var(--space-4) var(--space-3);
  }

  :global(.preview-dialog__search) {
    box-sizing: border-box;
    width: 100%;
    height: var(--size-control);
  }

  .preview-dialog__filter {
    font-size: var(--fs-2xs);
  }

  .preview-dialog__list {
    @include stack(var(--space-1));
    overflow: auto;
  }

  .preview-dialog__none {
    @include stack(var(--space-1));
    @include muted;
    margin: 0;
    padding: var(--space-2);
    font-size: var(--fs-sm);

    strong {
      color: var(--c-text);
      font-weight: var(--fw-medium);
    }
  }
</style>
