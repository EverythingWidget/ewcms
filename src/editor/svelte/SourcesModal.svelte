<script>
  import Input from './Input.svelte';
  import { plural } from '../lib/format.js';
  import { closeOnOutsideClick } from '../lib/modal.js';
  import { showValue } from '../lib/show-value.js';
  import Button from './Button.svelte';
  import { tick } from 'svelte';
  import Field from './Field.svelte';
  import LinkField from './LinkField.svelte';
  import NewSourceForm from './NewSourceForm.svelte';
  import Tabs from './Tabs.svelte';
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
  import { editorName, itemCount } from '../lib/editor-name.js';
  import { asLink } from '../../render/hrefs.js';
  import { pointer } from '../../render/helpers.js';
  import { schemaFile, sourceFile, sourceIdOf } from '../../render/files.js';
  import { itemIdProblem } from '../../render/schemas.js';
  import {
    PROPERTY_TYPE_NAMES,
    propertyKeyOf,
    propertyUses,
    renameItemId,
    withoutProperty,
  } from '../lib/source-edit.js';
  import { toast } from './toasts.svelte.js';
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

  let { live, bridge } = $props();

  let dialog = $state();
  const file = $derived(ui.sources.file);
  let confirming = $state(false);
  let idError = $state('');
  let tab = $state('items');
  let propAt = $state(0);
  let adding = $state(false);
  let newLabel = $state('');
  let newType = $state('text');
  let confirmingProp = $state(false);
  let creating = $state(false);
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
    // a copy: the store edits the schema in place, and a same object would not re-run what reads it
    return file ? { ...live.schema(file) } : { properties: [] };
  });
  const sid = $derived(file ? sourceIdOf(file) : '');
  const hasSchema = $derived(!!sid && !!live.current(schemaFile(sid)));
  const props = $derived(schema.properties || []);
  const propIndex = $derived(Math.max(0, Math.min(propAt, props.length - 1)));
  const prop = $derived(props[propIndex]);
  const propUses = $derived(prop ? propertyUses(list, prop) : 0);
  const TABS = [
    ['items', 'Items'],
    ['properties', 'Properties'],
  ];
  const typeOptions = (current) =>
    Object.entries({
      ...PROPERTY_TYPE_NAMES,
      ...(current && !PROPERTY_TYPE_NAMES[current] ? { [current]: current } : {}),
    });
  const fields = $derived(item ? itemFields(file, item, index, schema) : []);
  const halves = $derived(pairedHalves(fields));

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const isChanged = (it) =>
    !same(
      it,
      base.find((b) => b?.id === it?.id),
    );
  const fieldChanged = (f) => !same(valueAt(item, f.path), valueAt(base[index], f.path));
  const fileChanged = (f) => !same(live.current(f), live.base(f));

  const show = (value) => showValue(String(value ?? ''));

  function select(i) {
    if (i !== ui.sources.index) ui.sources.property = '';
    ui.sources.index = i;
    confirming = false;
    idError = '';
  }

  async function add() {
    const now = live.store.current[file].items;
    select(now.length);
    live.store.set(file, '/items', [...now, newItem(now, schema)], { source: 'panel' });
    if (narrow) detailOpen = true;
    await tick();
    dialog.querySelector('.field__input:not([disabled])')?.focus();
  }

  function remove() {
    const now = live.store.current[file].items;
    const at = index;
    select(Math.max(0, Math.min(at, now.length - 2)));
    const rest = now.filter((_, i) => i !== at);
    live.store.set(file, '/items', rest, { source: 'panel' });
    if (narrow) closeDetail();
  }

  let itemsEl = $state();
  const ld = listDrag({
    lists: () => [rowsOf(itemsEl, '.list-item-row')],
    shape: () => `${file}|${list?.length}`,
    ondrop: (d) => move(d.j, d.over.to),
    scroller: () => itemsEl,
    grabbing: true,
    edgeScroll: true,
    swallowClick: true,
  });
  const drag = $derived(ld.drag);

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

  const idTyped = (e) => slugify(e.currentTarget.value);
  function onIdInput(e) {
    idError = itemIdProblem(idTyped(e), list, index);
  }
  // Renaming an id: every link to the item follows it, in the same edit (one undo)
  function onIdChange(e) {
    const to = idTyped(e);
    const from = item.id;
    idError = itemIdProblem(to, list, index);
    if (idError || to === from) return;
    const edits = renameItemId(live.store.current, sid, from, to);
    live.store.batch(
      () => {
        live.store.set(file, `/items/${index}/id`, to, { source: 'panel' });
        for (const x of edits)
          live.store.set(x.file, pointer(x.parts), x.value, { source: 'panel' });
      },
      { source: 'panel' },
    );
    if (edits.length)
      toast(`${edits.length === 1 ? '1 link' : `${edits.length} links`} to it updated`, {
        kind: 'ok',
      });
  }

  async function createSource(name) {
    const id = await ui.createSource?.(name);
    if (!id) return;
    creating = false;
    await goTo(sourceFile(id));
  }

  const keys = $derived(props.map((f) => f.key));
  const setProps = (next) =>
    live.store.set(schemaFile(sid), '/properties', next, { source: 'panel' });
  async function addProperty(e) {
    e.preventDefault();
    const label = newLabel.trim();
    if (!label) return;
    const key = propertyKeyOf(label, keys);
    setProps([...props, { key, label, type: newType }]);
    propAt = props.length;
    adding = false;
    newLabel = '';
    newType = 'text';
  }
  function removeProperty() {
    const at = propIndex;
    live.store.batch(
      () => {
        setProps(props.filter((_, i) => i !== at));
        if (propUses)
          live.store.set(file, '/items', withoutProperty(list, prop.key), { source: 'panel' });
      },
      { source: 'panel' },
    );
    propAt = Math.max(0, Math.min(at, props.length - 2));
    confirmingProp = false;
  }
  async function askRemove() {
    if (!propUses) return removeProperty();
    confirmingProp = true;
    await tick();
    dialog.querySelector('.confirm button')?.focus();
  }
  const setProp = (key, value) =>
    live.store.set(schemaFile(sid), `/properties/${propIndex}/${key}`, value, {
      key: `prop:${sid}#${propIndex}/${key}`,
      source: 'panel',
    });
  function pickProperty(i) {
    propAt = i;
    confirmingProp = false;
    if (narrow) detailOpen = true;
  }
  function movePropertyTo(from, to) {
    const next = moveAt(props, from, to);
    if (next.every((p, k) => p === props[k])) return;
    propAt = movedIndex(propIndex, from, Math.max(0, Math.min(to, props.length - 1)));
    setProps(next);
  }
  let propsEl = $state();
  const pd = listDrag({
    lists: () => [rowsOf(propsEl, '.list-item-row')],
    shape: () => `${file}|props|${props.length}`,
    ondrop: (d) => movePropertyTo(d.j, d.over.to),
    scroller: () => propsEl,
    grabbing: true,
    edgeScroll: true,
    swallowClick: true,
  });
  const pdrag = $derived(pd.drag);

  async function goTo(next) {
    const from = file;
    ui.sources.file = next;
    tab = 'items';
    adding = creating = confirmingProp = false;
    propAt = 0;
    select(0);
    detailOpen = false;
    await tick();
    const back = from && dialog.querySelector(`[data-file="${CSS.escape(from)}"]`);
    (back || dialog.querySelector('.list-item-row__main'))?.focus();
  }

  function closeDetail() {
    if (!detailOpen) return;
    detailOpen = false;
    tick().then(() =>
      dialog
        ?.querySelector('.sources-modal__list .list-item-row.is-selected .list-item-row__main, .sources-modal__list .list-item-row__main')
        ?.focus(),
    );
  }

  function openItem(i) {
    select(i);
    if (narrow) {
      detailOpen = true;
      tick().then(() =>
        dialog?.querySelector('.explorer-split__detail [aria-label="Back to Sources"]')?.focus(),
      );
    }
  }

  $effect(() => {
    const now = narrow;
    if (lastNarrow === false && now && file && item) detailOpen = true;
    lastNarrow = now;
  });

  async function onopen() {
    const { edit } = ui.sources;
    if (!files.includes(ui.sources.file)) ui.sources.file = '';
    select(ui.sources.index);
    const reveal = takeSourcesReveal() || Boolean(edit || ui.sources.property);
    if (narrow && file && reveal) detailOpen = true;
    await tick();
    if (edit) ui.sources.property = fields.find((f) => f.edit === edit)?.key || '';
    ui.sources.edit = null;
    await tick();
    const at = fields.find((f) => f.key === ui.sources.property);
    const field = at && dialog.querySelector(`[data-edit="${CSS.escape(at.edit)}"]`);
    if (!field) return void (file || dialog.querySelector('.list-item-row__main')?.focus());
    const pane = field.closest('.sources-modal__detail');
    if (pane) {
      const top =
        field.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop;
      pane.scrollTop = Math.max(0, top - pane.clientHeight / 3);
    }
    field.querySelector('.field__input, button')?.focus({ preventScroll: true });
  }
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
      crumbs={[]}
      back=""
      onclose={() => closeModal('sources')}
    />
    <div class="sources-modal__files-wrap">
      <header class="row sources-modal__files-head">
        <span
          >{plural(files.length, 'source')}<InfoHelp label="About Sources"
            >Each source holds items, such as people or places. Every item has one key, its
            <b>id</b> like <code>noor-vermeer</code>: its page address and what links point at. It
            is made from the title when the item is added; you can change it, and the links to it
            follow. What an item has is set in the source’s <b>Properties</b>.</InfoHelp
          ></span
        >
        <Button icon="plus" disabled={creating} onclick={() => (creating = true)}>New source</Button
        >
      </header>
      {#if creating}
        <div class="sources-modal__files-new">
          <NewSourceForm oncreate={createSource} oncancel={() => (creating = false)} />
        </div>
      {/if}
      <ul class="list sources-modal__files" aria-label="Sources">
        {#each files as f (f)}
          {@const items = live.current(f)?.items}
          <li>
            <ListItemRow
              tone="modal"
              icon="file-lines"
              name={editorName(f)}
              meta={Array.isArray(items) ? itemCount(items.length) : 'not a list'}
              unsaved={fileChanged(f)}
              data-file={f}
              onclick={() => goTo(f)}
            />
          </li>
        {:else}
          <li>
            <Hint>No sources yet.</Hint>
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
            { label: editorName(file), onclick: closeDetail },
            ...(item ? [{ label: itemName(item, schema) }] : []),
          ]}
          back="Back to Sources"
          onback={() => goTo('')}
          onclose={() => closeModal('sources')}
        />
      {/snippet}
      {#snippet listHead()}
        <ExplorerHead
          title="Sources"
          icon="fa-database"
          sep="/"
          crumbs={[{ label: editorName(file) }]}
          back="Back to Sources"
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
            { label: editorName(file), onclick: closeDetail },
            ...(item ? [{ label: itemName(item, schema) }] : []),
          ]}
          back="Back to Sources"
          onback={closeDetail}
          onclose={() => closeModal('sources')}
        />
      {/snippet}
      {#snippet listPane()}
        <nav class="sources-modal__list" aria-label={tab === 'items' ? 'Items' : 'Properties'}>
          <Tabs
            tabs={TABS}
            value={tab}
            onpick={(v) => ((tab = v), (confirmingProp = false))}
            label="Source"
            id="sources-tabs"
            fill
          />
          {#if tab === 'properties'}
            <header class="row sources-modal__list-head">
              <span
                >{props.length}
                {props.length === 1 ? 'property' : 'properties'}<InfoHelp label="About properties"
                  ><b>Properties</b>: what every item of this source has, such as a title, an image
                  or a price. A property's key is made from its label when it is added and fixed
                  after: templates use it. Drag a row's grip to change the order the editor shows
                  them in.</InfoHelp
                ></span
              >
              <Button icon="plus" disabled={adding || !hasSchema} onclick={() => (adding = true)}
                >Add</Button
              >
            </header>
            {#if !hasSchema}
              <Hint>
                This source has no schema file: its properties are read from its items. A source
                made with New source has one.
              </Hint>
            {/if}
            {#if adding}
              <form class="sources-modal__add" aria-label="Add property" onsubmit={addProperty}>
                <Field label="Label" wrap>
                  <Input
                    bind:value={newLabel}
                    aria-label="Property label"
                    placeholder="e.g. From price"
                    {@attach (n) => n.focus()}
                  />
                </Field>
                <Field
                  label="Type"
                  type="select"
                  options={typeOptions('')}
                  value={newType}
                  onvalue={(v) => (newType = v)}
                />
                <Hint>
                  Key <code>{propertyKeyOf(newLabel, keys)}</code> · fixed once added, templates use it
                </Hint>
                <div class="sources-modal__add-actions">
                  <Button onclick={() => ((adding = false), (newLabel = ''))}>Cancel</Button>
                  <Button type="submit" variant="primary" disabled={!newLabel.trim()}
                    >Add property</Button
                  >
                </div>
              </form>
            {/if}
            <div class="list sources-modal__list-items" role="list" bind:this={propsEl}>
              {#each props as f, i (f.key)}
                {@const lifted = pdrag?.moving && pdrag.j === i}
                <ListItemRow
                  tone="modal"
                  role="listitem"
                  grip
                  go={narrow}
                  lead={pad(i)}
                  name={f.label || f.key}
                  meta={PROPERTY_TYPE_NAMES[f.type] ?? f.type}
                  selected={i === propIndex}
                  unsaved={!same(f, (live.base(schemaFile(sid))?.properties || [])[i])}
                  index={i}
                  length={props.length}
                  {lifted}
                  drop={pd.dropAt(i)}
                  dragY={lifted ? pdrag.dy : null}
                  ongrab={(e) => pd.grab(e, { j: i })}
                  onmove={movePropertyTo}
                  aria-current={i === propIndex}
                  onclick={() => pickProperty(i)}
                />
              {/each}
            </div>
          {:else if isList}
            <header class="row sources-modal__list-head">
              <span
                >{plural(list.length, 'item')}<InfoHelp label="About the order"
                  ><b>Order</b>: every List of this source shows its items in this order. Drag a
                  row's grip (or Alt+↑/↓ on it) to move it; Save writes the new order.</InfoHelp
                ></span
              >
              <Button icon="plus" onclick={add}>Add</Button>
            </header>
            <div class="list sources-modal__list-items" role="list" bind:this={itemsEl}>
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
              <Hint class="sources-modal__list-note">
                Added and deleted items show in the preview after Save.
              </Hint>
            {/if}
          {:else}
            <Hint>{editorName(file)} is not a list.</Hint>
          {/if}
        </nav>
      {/snippet}
      {#snippet detailPane()}
        <section class="sources-modal__detail">
          {#if tab === 'properties'}
            {#if !prop}
              <Hint>No properties yet. Add one on the left.</Hint>
            {:else}
              <header class="sources-modal__detail-head">
                <h4 class="sources-modal__item-title">{prop.label || prop.key}</h4>
                {#if confirmingProp}
                  <span class="confirm">
                    {plural(propUses, 'item')}
                    {propUses === 1 ? 'has' : 'have'} a {prop.label || prop.key}. Remove it and its
                    values?
                    <Button onclick={() => (confirmingProp = false)}>Cancel</Button>
                    <Button variant="danger" icon="trash" onclick={removeProperty}>Remove</Button>
                  </span>
                {:else}
                  <Button
                    variant="danger"
                    icon="trash"
                    disabled={prop.key === schema.title}
                    title={prop.key === schema.title ? 'It names each item: it stays' : ''}
                    onclick={askRemove}>Remove</Button
                  >
                {/if}
              </header>
              <div class="fields">
                <Field
                  label="Label"
                  value={prop.label || ''}
                  onvalue={(v) => setProp('label', v)}
                />
                <Field
                  label="Type"
                  type="select"
                  options={typeOptions(prop.type)}
                  value={prop.type}
                  onvalue={(v) => setProp('type', v)}
                />
                <Hint>Key <code>{prop.key}</code> · fixed, templates use it</Hint>
              </div>
            {/if}
          {:else if !isList}
            <Hint>{editorName(file)} is not a list.</Hint>
          {:else if !item}
            <Hint>No items yet. Add one on the left.</Hint>
          {:else}
            <header class="sources-modal__detail-head">
              <h4 class="sources-modal__item-title">{itemName(item, schema)}</h4>
              {#if confirming}
                <span class="confirm">
                  Delete {itemName(item, schema)}?
                  <Button onclick={() => (confirming = false)}>Cancel</Button>
                  <Button variant="danger" icon="trash" onclick={remove}>Delete</Button>
                </span>
              {:else}
                <Button variant="danger" icon="trash" onclick={askDelete}>Delete</Button>
              {/if}
            </header>

            <div class="fields">
              <Field
                label="Id"
                help="Its page address and what links point at. Changing it updates the links to it."
                error={idError}
                wrap
              >
                <Input
                  invalid={!!idError}
                  spellcheck="false"
                  aria-label="Id"
                  attach={[show(item.id)]}
                  oninput={onIdInput}
                  onchange={onIdChange}
                  onblur={(e) => {
                    e.currentTarget.value = item.id ?? '';
                    idError = '';
                  }}
                />
              </Field>

              {#each fields as f (f.edit)}
                {#if f.type === 'link'}
                  <LinkField
                    {live}
                    edit={f.edit}
                    label={f.label}
                    value={asLink(valueAt(item, f.path))}
                    unsaved={fieldChanged(f)}
                    selected={ui.sources.property === f.key}
                    empty="No link"
                    help={f.help}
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

  .sources-modal__files-wrap {
    grid-column: 1 / -1;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .sources-modal__files-head {
    justify-content: space-between;
    padding: var(--space-4) var(--space-4) 0;
    @include muted;
    @include heading-caps;
  }

  .sources-modal__files-new {
    padding: var(--space-3) var(--space-3) 0;
  }

  .sources-modal__add {
    @include stack(var(--space-3));
    margin-bottom: var(--space-3);
    padding: var(--space-3);
    border-radius: var(--radius-lg);
    background: var(--c-surface-2);
  }

  .sources-modal__add-actions {
    @include row(var(--space-2));
    justify-content: flex-end;
  }

  .sources-modal__files {
    flex: 1;
    min-height: 0;
    align-content: start;
    gap: var(--space-1);
    overflow: auto;
    padding: var(--space-4) var(--space-3) 20px;
  }

  .sources-modal__list {
    overflow: auto;
    padding: var(--space-4) var(--space-3) 20px;
  }

  .sources-modal__list-head {
    justify-content: space-between;
    padding: 0 var(--space-2) var(--space-3);
    @include muted;
    @include heading-caps;
  }

  .sources-modal__list-items {
    gap: var(--space-1);
  }
  :global(.sources-modal__list-note) {
    margin: var(--space-3) var(--space-2) 0;
  }

  .sources-modal__detail {
    container-type: inline-size;
    overflow: auto;
    padding: var(--space-4) var(--space-5) var(--space-5);
    @include stack(var(--space-3));
    align-content: start;
  }

  .sources-modal__detail-head {
    @include row(var(--space-3));
    min-height: var(--size-control);
    margin-bottom: var(--space-1);

    .sources-modal__item-title {
      flex: 1;
      min-width: 0;
      @include heading-caps;
    }
  }

  .sources-modal__detail :global(.field__input:disabled) {
    color: var(--c-text-muted);
    cursor: not-allowed;
  }

  .sources-modal__item-title {
    margin: 0;
    @include heading-caps;
    color: var(--c-text);
  }
</style>
