<!--
  Sources: the lists in content/en/sources/ (people, places, projects, ...). It starts on
  the files with their item counts; click one to enter it: its items on the left, the
  selected item's properties on the right, Back returns to the files. Below 640px (the
  window's own width) one pane at a time (ExplorerSplit): the items fill the window, a row
  opens the item (it slides in from the right with its header), Back on the item returns to
  the list, Back on the list to the files. Mounted once in
  App.svelte; openSources() (modals.svelte.js) opens it: Sources in the areas list (the
  files), a Source edit button, the item modal's edit buttons (on top of that modal, which is
  there again when it closes) or a click on a list item in the preview (straight into that
  file, item or field). Where it is lives in ui.sources, so persist.js can bring it back after
  a refresh.
  The items' order is the source's: the order every List of it shows (All, From URL). A row's
  grip drags it to another place (list-drag.svelte.js, as ListField and the Pages list), or
  Alt+↑/↓ on the grip; one undo step, written to sources/<id>.json on Save. The selection
  follows its item.
  What an item has comes from its source's schema (sources/<id>.schema.json, else inferred:
  src/render/schemas.js): the properties, their labels, types, widths and help, its name and slug.
-->
<script>
  import { plural } from '../lib/format.js';
  import { closeOnOutsideClick } from '../lib/modal.js';
  import { showValue } from '../lib/show-value.js';
  import Button from './Button.svelte';
  import { tick } from 'svelte';
  import Field from './Field.svelte';
  import LinkField from './LinkField.svelte';
  import ExplorerHead from './ExplorerHead.svelte';
  import ExplorerSplit from './ExplorerSplit.svelte';
  import ListItemRow from './ListItemRow.svelte';
  import { explorerWindowWidth, isExplorerNarrow } from '../lib/explorer-split.js';
  import { ui } from './ui.svelte.js';
  import InfoHelp from './InfoHelp.svelte';
  import { listDrag, rowsOf } from './list-drag.svelte.js';
  import { moveAt, movedIndex } from '../lib/reorder.js';
  import { closeModal, modal, takeSourcesReveal } from './modals.svelte.js';
  import { isSource } from './content-groups.js';
  import { baseName } from '../../render/files.js';
  import { asLink } from '../../render/hrefs.js';
  import {
    itemName,
    itemMeta,
    pad,
    pairedHalves,
    slugify,
    itemFields,
    newItem,
    valueAt,
  } from './source-items.js';
  import Hint from './Hint.svelte';

  // live: reactive store (live.svelte.js); bridge: the preview (../preview-runtime.js)
  let { live, bridge } = $props();

  let dialog = $state();
  const file = $derived(ui.sources.file); // '' = the list of files
  let confirming = $state(false); // "Delete X?" is showing
  let slugBad = $state(false);
  // the one-pane layout (window width < 640): not persisted; entering a file shows the list
  let narrow = $state(isExplorerNarrow(explorerWindowWidth()));
  let detailOpen = $state(false);
  let lastNarrow;

  const files = $derived.by(() => {
    return Object.keys(live.files).filter(isSource).sort();
  });
  const list = $derived(live.current(file)?.items);
  const base = $derived(live.base(file)?.items || []);
  const isList = $derived(Array.isArray(list));
  const index = $derived(isList ? Math.max(0, Math.min(ui.sources.index, list.length - 1)) : 0);
  const item = $derived(isList ? list[index] : undefined);
  const schema = $derived.by(() => {
    return file ? live.schema(file) : { properties: [] };
  });
  const slugField = $derived(schema.properties.find((f) => f.key === schema.slug));
  const fields = $derived(item ? itemFields(file, item, index, schema) : []);
  const halves = $derived(pairedHalves(fields));

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // An item is changed when it differs from the saved item with the same slug.
  const slugOf = (it) => it?.[schema.slug || 'slug'];
  const isChanged = (it) =>
    !same(
      it,
      base.find((b) => slugOf(b) === slugOf(it)),
    );
  const fieldChanged = (f) => !same(valueAt(item, f.path), valueAt(base[index], f.path));
  const fileChanged = (f) => !same(live.current(f), live.base(f));

  /** Show the stored value in an input, except while the user is typing in it. */
  const show = (value) => showValue(String(value ?? ''));

  function select(i) {
    if (i !== ui.sources.index) ui.sources.property = '';
    ui.sources.index = i;
    confirming = false;
    slugBad = false;
  }

  async function add() {
    const now = live.store.current[file].items;
    select(now.length);
    live.store.set(file, '/items', [...now, newItem(now, schema)], { source: 'panel' });
    if (narrow) detailOpen = true;
    await tick();
    dialog.querySelector('.tf__input:not([disabled])')?.focus();
  }

  function remove() {
    const now = live.store.current[file].items;
    const at = index;
    select(Math.max(0, Math.min(at, now.length - 2)));
    const rest = now.filter((_, i) => i !== at);
    live.store.set(file, '/items', rest, { source: 'panel' });
    if (narrow) closeDetail();
  }

  // ---- the order: a row's grip drags it (list-drag.svelte.js); Alt+↑/↓ is ListItemRow's
  let itemsEl = $state();
  const ld = listDrag({
    lists: () => [rowsOf(itemsEl, '.lirow')],
    shape: () => `${file}|${list?.length}`,
    ondrop: (d) => move(d.j, d.over.to),
    scroller: () => itemsEl,
    grabbing: true,
    edgeScroll: true,
    swallowClick: true,
  });
  const drag = $derived(ld.drag);

  /** Item `from` to place `to`: one undo step; the selected item stays selected. */
  function move(from, to) {
    const now = live.store.current[file].items;
    const next = moveAt(now, from, to);
    if (next.every((it, k) => it === now[k])) return;
    const sel = movedIndex(index, from, Math.max(0, Math.min(to, now.length - 1)));
    live.store.set(file, '/items', next, { source: 'panel' });
    ui.sources.index = sel;
  }

  async function askDelete() {
    confirming = true;
    await tick();
    dialog.querySelector('.confirm button')?.focus();
  }

  function onSlug(e) {
    const slug = slugify(e.currentTarget.value);
    const at = index;
    slugBad =
      !slug || live.store.current[file].items.some((it, k) => k !== at && slugOf(it) === slug);
    if (!slugBad)
      live.store.set(file, `/items/${at}/${schema.slug}`, slug, {
        key: `slug:${file}#${at}`,
        source: 'panel',
      });
  }

  /** Enter a file ('' = back to the list of files), keeping the keyboard focus in the modal. */
  async function goTo(next) {
    const from = file;
    ui.sources.file = next;
    select(0);
    detailOpen = false;
    await tick();
    const back = from && dialog.querySelector(`[data-file="${CSS.escape(from)}"]`);
    (back || dialog.querySelector('.lirow__main'))?.focus();
  }

  function closeDetail() {
    if (!detailOpen) return;
    detailOpen = false;
    tick().then(() =>
      dialog
        ?.querySelector('.sources-list .lirow.is-sel .lirow__main, .sources-list .lirow__main')
        ?.focus(),
    );
  }

  function openItem(i) {
    select(i);
    if (narrow) {
      detailOpen = true;
      tick().then(() =>
        dialog?.querySelector('.exsplit__detail [aria-label="Back to list"]')?.focus(),
      );
    }
  }

  // wide → narrow: they were already seeing the fields, keep them; first paint does not open
  $effect(() => {
    const now = narrow;
    if (lastNarrow === false && now && file && item) detailOpen = true;
    lastNarrow = now;
  });

  /**
   * Shown (openSources): on the list of files, or straight into a file at its item, optionally
   * on one field (ui.sources.edit, its data-edit): focused, scrolled to and highlighted
   * (ui.sources.property, its key).
   */
  async function onopen() {
    const { edit } = ui.sources;
    if (!files.includes(ui.sources.file)) ui.sources.file = '';
    select(ui.sources.index);
    const reveal = takeSourcesReveal() || Boolean(edit || ui.sources.property);
    if (narrow && file && reveal) detailOpen = true;
    await tick(); // rendered, so the field below exists
    if (edit) ui.sources.property = fields.find((f) => f.edit === edit)?.key || '';
    ui.sources.edit = null;
    await tick();
    const at = fields.find((f) => f.key === ui.sources.property);
    const field = at && dialog.querySelector(`[data-edit="${CSS.escape(at.edit)}"]`);
    if (!field) return void (file || dialog.querySelector('.lirow__main')?.focus());
    const pane = field.closest('.sources-detail');
    if (pane) {
      const top =
        field.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop;
      pane.scrollTop = Math.max(0, top - pane.clientHeight / 3);
    }
    field.querySelector('.tf__input, button')?.focus({ preventScroll: true });
  }
  // it waits for the content (a refresh opens it before it is loaded), not for a source file:
  // a site without one would keep it, and every modal above it, on the stack unshown (G1)
  const ready = () => live.loaded;
</script>

<dialog
  class={['modal__box sources-modal', file && 'has-split']}
  aria-label="Sources"
  bind:this={dialog}
  {@attach closeOnOutsideClick}
  {@attach modal('sources', { onopen, ready })}
>
  {#if !file}
    <ExplorerHead
      title="Sources"
      icon="fa-database"
      sep="/"
      crumbs={[{ label: 'sources' }]}
      back=""
      onclose={() => closeModal('sources')}
    />
    <div class="sources-files-wrap">
      <Hint flush class="sources-files__about">
        Your lists, one file each<InfoHelp label="About source files"
          >Each is <code>content/en/sources/&lt;name&gt;.json</code>:
          <code>{'{ "version": 1, "items": [ … ] }'}</code>, not a bare array. Every item has an
          <b>id</b> like <code>itm-k3x9</code> (<code>p-</code> and 4–12 lowercase letters or
          digits), given once and never changed; <b>Add</b> makes one. What an item has:
          <code>&lt;name&gt;.schema.json</code> next to it.</InfoHelp
        >
      </Hint>
      <ul class="list sources-files" aria-label="Source files">
        {#each files as f (f)}
          {@const items = live.current(f)?.items}
          <li>
            <ListItemRow
              tone="modal"
              icon="file-lines"
              name={baseName(f)}
              meta={Array.isArray(items) ? `${items.length} items` : 'not a list'}
              unsaved={fileChanged(f)}
              data-file={f}
              onclick={() => goTo(f)}
            />
          </li>
        {:else}
          <li>
            <Hint>
              No source files yet: add one as <code>content/en/sources/&lt;name&gt;.json</code>.
            </Hint>
          </li>
        {/each}
      </ul>
    </div>
  {:else}
    <ExplorerSplit bind:narrow open={detailOpen}>
      {#snippet head()}
        <ExplorerHead
          title="Sources"
          icon="fa-database"
          sep="/"
          crumbs={[
            { label: 'sources', onclick: () => goTo('') },
            { label: baseName(file), onclick: closeDetail },
            ...(item ? [{ label: itemName(item, schema) }] : []),
          ]}
          back="Back to files"
          onback={() => goTo('')}
          onclose={() => closeModal('sources')}
        />
      {/snippet}
      {#snippet listHead()}
        <ExplorerHead
          title="Sources"
          icon="fa-database"
          sep="/"
          crumbs={[{ label: 'sources', onclick: () => goTo('') }, { label: baseName(file) }]}
          back="Back to files"
          onback={() => goTo('')}
          onclose={() => closeModal('sources')}
        />
      {/snippet}
      {#snippet detailHead()}
        <ExplorerHead
          title="Sources"
          icon="fa-database"
          sep="/"
          crumbs={[
            { label: 'sources', onclick: () => goTo('') },
            { label: baseName(file), onclick: closeDetail },
            ...(item ? [{ label: itemName(item, schema) }] : []),
          ]}
          back="Back to list"
          onback={closeDetail}
          onclose={() => closeModal('sources')}
        />
      {/snippet}
      {#snippet listPane()}
        <nav class="sources-list" aria-label="Items">
          {#if isList}
            <header class="row sources-list__head">
              <span
                >{plural(list.length, 'item')}<InfoHelp label="About the order"
                  ><b>Order</b>: every List of this source shows its items in this order. Drag a
                  row's grip (or Alt+↑/↓ on it) to move it; Save writes the new order.</InfoHelp
                ></span
              >
              <Button size="small" icon="plus" onclick={add}>Add</Button>
            </header>
            <div class="list sources-list__items" role="list" bind:this={itemsEl}>
              {#each list as it, i (i)}
                {@const lifted = drag?.moving && drag.j === i}
                <ListItemRow
                  tone="modal"
                  role="listitem"
                  grip
                  go={narrow}
                  lead={pad(i)}
                  name={itemName(it, schema)}
                  meta={itemMeta(it, schema)}
                  selected={i === index}
                  unsaved={isChanged(it)}
                  index={i}
                  length={list.length}
                  {lifted}
                  drop={ld.dropAt(i)}
                  dragY={lifted ? drag.dy : null}
                  ongrab={(e) => ld.grab(e, { j: i })}
                  onmove={move}
                  aria-current={i === index}
                  onclick={() => openItem(i)}
                />
              {/each}
            </div>
            {#if list.length !== base.length}
              <Hint class="sources-list__note">
                Added and deleted items show in the preview after Save.
              </Hint>
            {/if}
          {:else}
            <Hint>{baseName(file)} is not a list.</Hint>
          {/if}
        </nav>
      {/snippet}
      {#snippet detailPane()}
        <section class="sources-detail">
          {#if !isList}
            <Hint>{baseName(file)} is not a list.</Hint>
          {:else if !item}
            <Hint>No items yet. Add one on the left.</Hint>
          {:else}
            <header class="sources-detail__head">
              <h4 class="sources-item__title">{itemName(item, schema)}</h4>
              {#if confirming}
                <span class="confirm">
                  Delete {itemName(item, schema)}?
                  <Button size="small" onclick={() => (confirming = false)}>Cancel</Button>
                  <Button variant="danger" size="small" icon="trash" onclick={remove}>Delete</Button
                  >
                </span>
              {:else}
                <Button variant="danger" size="small" icon="trash" onclick={askDelete}
                  >Delete</Button
                >
              {/if}
            </header>

            <div class="fields">
              {#if slugField}
                <!-- the slug is the page URL: once saved, a new one redirects the old (on Save) -->
                <Field label={slugField.label} help={slugField.help} wrap>
                  <input
                    class={['tf__input', slugBad && 'is-invalid']}
                    spellcheck="false"
                    {@attach show(slugOf(item))}
                    oninput={onSlug}
                    onblur={(e) => {
                      e.currentTarget.value = slugOf(item) ?? '';
                      slugBad = false;
                    }}
                  />
                </Field>
              {/if}

              {#each fields as f (f.edit)}
                {#if f.type === 'link'}
                  <!-- a link: a link object ({ page } | { item } | { href }); an old text reads as its
                       href; no link is '' -->
                  <LinkField
                    {live}
                    edit={f.edit}
                    label={f.label}
                    value={asLink(valueAt(item, f.path))}
                    unsaved={fieldChanged(f)}
                    selected={ui.sources.property === f.key}
                    empty="No link"
                    onfocus={() => {
                      ui.sources.property = f.key;
                      bridge.focusEdit(f.edit);
                    }}
                    onvalue={(value) =>
                      live.store.set(file, f.ptr, value ?? '', {
                        key: `text:${f.edit}`,
                        source: 'panel',
                      })}
                  />
                {:else}
                  <Field
                    {...f}
                    half={halves.has(f.edit)}
                    value={valueAt(item, f.path)}
                    unsaved={fieldChanged(f)}
                    selected={ui.sources.property === f.key}
                    onfocus={() => {
                      ui.sources.property = f.key;
                      bridge.focusEdit(f.edit);
                    }}
                    onvalue={(value) =>
                      live.store.set(file, f.ptr, value, {
                        key: `text:${f.edit}`,
                        source: 'panel',
                      })}
                  />
                {/if}
              {/each}
            </div>
          {/if}
        </section>
      {/snippet}
    </ExplorerSplit>
  {/if}
</dialog>

<style lang="scss">
  @use '../styles/mixins' as *;

  // the Sources modal is a <dialog>: header on top, then the files, or ExplorerSplit (list +
  // detail; below 640px one pane at a time)
  dialog.sources-modal {
    width: min(1100px, 92vw);
    height: calc(100vh - 64px);
    max-height: 900px;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    padding: 0;
    overflow: hidden;

    &:not([open]) {
      display: none;
    }

    &.has-split {
      grid-template-rows: minmax(0, 1fr);
    }
  }

  // the list of files, across the whole modal, under a line about them (F32)
  .sources-files-wrap {
    grid-column: 1 / -1;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    min-height: 0;
  }

  :global(.sources-files__about) {
    padding: var(--space-4) var(--space-3) 0;
  }

  .sources-files {
    grid-column: 1 / -1;
    align-content: start;
    gap: var(--space-1);
    overflow: auto;
    padding: var(--space-4) var(--space-3) 20px;
  }

  // the file's items (the list | detail divider lives on ExplorerSplit, wide only)
  .sources-list {
    overflow: auto;
    padding: var(--space-4) var(--space-3) 20px;
  }

  .sources-list__head {
    justify-content: space-between;
    padding: 0 var(--space-2) var(--space-3);
    @include muted;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }

  .sources-list__items {
    gap: var(--space-1);
  }
  :global(.sources-list__note) {
    margin: var(--space-3) var(--space-2) 0;
  }

  // right: the selected item
  .sources-detail {
    container-type: inline-size;
    overflow: auto;
    padding: var(--space-4) var(--space-5) var(--space-5);
    @include stack(var(--space-3));
    align-content: start;
  }

  .sources-detail__head {
    @include row(var(--space-3));
    min-height: var(--size-control);
    margin-bottom: var(--space-1);

    .sources-item__title {
      flex: 1;
      min-width: 0;
    }
  }

  .sources-detail :global(.tf__input:disabled) {
    color: var(--c-text-muted);
    cursor: not-allowed;
  }

  .sources-item__title {
    margin: 0;
    font-size: var(--fs-base);
    font-weight: 500;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--c-text);
  }
</style>
