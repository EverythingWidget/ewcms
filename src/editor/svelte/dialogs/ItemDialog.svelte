<script>
  import Input from '../controls/Input.svelte';
  import { tick } from 'svelte';
  import Dialog from './Dialog.svelte';
  import ListItemRow from '../controls/ListItemRow.svelte';
  import NewSourceForm from '../sources/NewSourceForm.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { argsOf, closeDialog } from './dialogs.svelte.js';
  import Hint from '../controls/Hint.svelte';
  import { editorName, itemCount } from '../../lib/editor-name.js';

  const args = $derived(argsOf('itemDialog') || {});
  const items_ = $derived((args.mode ?? 'item') === 'item');
  const value = $derived(args.value);
  const none = $derived(args.none === undefined ? 'None' : args.none);
  const itemsOf = (id) => args.itemsOf?.(id) || [];
  const nameOf = (id, it) => args.nameOf?.(id, it) || '';
  const onsource = $derived(args.onsource);
  const label = $derived(args.label || (items_ ? 'Source item' : 'Source list'));
  const current = $derived(items_ ? value?.source || '' : value || '');
  let dialog = $state();
  let source = $state('');
  let query = $state('');
  let creating = $state(false);

  const q = $derived(query.trim().toLowerCase());
  const sources = $derived(
    (args.sourceIds || []).filter((id) => !q || id.toLowerCase().includes(q)),
  );
  const items = $derived(
    source
      ? itemsOf(source)
          .map((it, i) => ({ it, i, name: nameOf(source, it) }))
          .filter((r) => !q || r.name.toLowerCase().includes(q))
      : [],
  );

  async function focus(id = '') {
    await tick();
    const row = id && dialog.querySelector(`[data-pick="${CSS.escape(id)}"]`);
    (
      row ||
      dialog.querySelector('.list-item-row.is-selected .list-item-row__main') ||
      dialog.querySelector('.item-dialog__search')
    )?.focus();
  }
  function onopen() {
    const at = args.at ?? (items_ ? current : '');
    source = items_ ? at : '';
    query = '';
    creating = false;
    focus(args.id || (!items_ ? at : ''));
  }
  function enter(id) {
    source = id;
    query = '';
    focus();
  }
  function pick(next) {
    const { onpick } = args;
    closeDialog('itemDialog');
    onpick(next);
  }
  // New source (picking a list): made on disk, then picked
  async function createSource(name) {
    const id = await ui.createSource?.(name);
    if (!id) return;
    creating = false;
    pick(id);
  }
  const noSources = $derived(!(args.sourceIds || []).length);
  const edit = (id, index = -1) => onsource(`sources/${id}.json`, Math.max(0, index));
</script>

{#snippet row(props, editLabel, onedit)}
  <ListItemRow tone="dialog" {...props} {editLabel} onedit={onsource ? onedit : undefined} />
{/snippet}

<Dialog
  name="itemDialog"
  size="m"
  class="item-dialog"
  flush
  bind:dialog
  {onopen}
  title={label}
  icon="fa-database"
  crumbs={source ? [{ label: editorName(source) }] : []}
  sep="/"
  back={source ? 'Back to sources' : ''}
  onback={() => enter('')}
>
  <div class="item-dialog__body">
    {#if source || !noSources}
      <Input
        class="item-dialog__search"
        type="search"
        placeholder={source ? 'Search items' : 'Search sources'}
        aria-label="Search"
        bind:value={query}
      />
    {/if}
    <div class="item-dialog__list">
      {#if !source}
        {#if none !== null}
          <ListItemRow
            tone="dialog"
            icon="ban"
            name={none}
            meta={items_ ? 'No item: the widget settings show their own text' : 'No source'}
            selected={!current}
            onclick={() => pick(undefined)}
          />
        {/if}
        {#each sources as id (id)}
          {@render row(
            {
              icon: 'database',
              name: editorName(id),
              meta: itemCount(itemsOf(id).length),
              selected: current === id,
              go: items_,
              'data-pick': id,
              onclick: () => (items_ ? enter(id) : pick(id)),
            },
            `Edit ${editorName(id)} in Sources`,
            () => edit(id),
          )}
        {/each}
        {#if noSources}<Hint>No sources yet: make one in Sources.</Hint>{/if}
        {#if !items_}
          {#if creating}
            <NewSourceForm oncreate={createSource} oncancel={() => (creating = false)} />
          {:else}
            <ListItemRow
              tone="dialog"
              icon="plus"
              name="New source"
              meta="An empty list you fill in Sources"
              onclick={() => (creating = true)}
            />
          {/if}
        {/if}
      {:else}
        {#each items as r (r.it?.id ?? r.i)}
          {@render row(
            {
              lead: String(r.i + 1).padStart(2, '0'),
              name: r.name,
              selected: current === source && value?.id === r.it?.id,
              'data-pick': r.it?.id,
              onclick: () => pick({ source, id: r.it.id }),
            },
            `Edit ${r.name} in Sources`,
            () => edit(source, r.i),
          )}
        {:else}
          <Hint>Nothing found.</Hint>
        {/each}
      {/if}
    </div>
  </div>
</Dialog>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .item-dialog__body {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    min-height: 0;
    padding: var(--space-4) var(--space-3);
  }

  :global(.item-dialog__search) {
    box-sizing: border-box;
    width: 100%;
    height: var(--size-control);
  }

  .item-dialog__list {
    @include stack(var(--space-1));
    overflow: auto;
  }
</style>
