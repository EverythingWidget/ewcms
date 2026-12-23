<script>
  import { plural } from '../../lib/format.js';
  import Button from '../controls/Button.svelte';
  import ConfirmRow from '../controls/ConfirmRow.svelte';
  import InfoHelp from '../controls/InfoHelp.svelte';
  import ListItem from '../controls/ListItem.svelte';
  import { listDrag, itemsOf } from '../controls/list-drag.svelte.js';
  import { moveAt, movedIndex } from '../../lib/reorder.js';
  import { schemaFile, sourceIdOf } from '../../../render/content/files.js';
  import {
    PROPERTY_TYPE_NAMES,
    propertyKeyOf,
    propertyUses,
    withoutProperty,
  } from '../../lib/source-edit.js';
  import { pad } from './source-items.js';
  import Hint from '../controls/Hint.svelte';
  import Form from '../fields/Form.svelte';
  import { sourcePropertiesFormSchema } from '../../forms/panels.js';
  import sourcePropertiesSchema from '../../forms/source-properties.form.schema.json';
  import { createStore } from '../../store.js';
  import { createLive } from '../state/live.svelte.js';

  let {
    pane,
    live,
    file,
    narrow,
    openDetail,
    propAt = $bindable(),
    adding = $bindable(),
    confirmingProp = $bindable(),
  } = $props();

  const list = $derived(live.current(file)?.items);
  const schema = $derived.by(() => {
    return file ? { ...live.schema(file) } : { properties: [] };
  });
  const sid = $derived(file ? sourceIdOf(file) : '');
  const hasSchema = $derived(!!sid && !!live.current(schemaFile(sid)));
  const props = $derived(schema.properties || []);
  const propIndex = $derived(Math.max(0, Math.min(propAt, props.length - 1)));
  const prop = $derived(props[propIndex]);
  const propUses = $derived(prop ? propertyUses(list, prop) : 0);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const typeOptions = (current) =>
    Object.entries({
      ...PROPERTY_TYPE_NAMES,
      ...(current && !PROPERTY_TYPE_NAMES[current] ? { [current]: current } : {}),
    });

  const keys = $derived(props.map((f) => f.key));
  const setProps = (next) =>
    live.store.set(schemaFile(sid), '/properties', next, { source: 'panel' });
  async function addProperty(e) {
    e.preventDefault();
    const label = addLabel.trim();
    const type = addLive.get('new-property.json', '/type') || 'text';
    if (!label) return;
    const key = propertyKeyOf(label, keys);
    setProps([...props, { key, label, type }]);
    propAt = props.length;
    adding = false;
    addStore.load({ 'new-property.json': { label: '', type: 'text' } });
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
  function askRemove() {
    if (!propUses) return removeProperty();
    confirmingProp = true;
  }
  function pickProperty(i) {
    propAt = i;
    confirmingProp = false;
    if (narrow) openDetail();
  }
  function movePropertyTo(from, to) {
    const next = moveAt(props, from, to);
    if (next.every((p, k) => p === props[k])) return;
    propAt = movedIndex(propIndex, from, Math.max(0, Math.min(to, props.length - 1)));
    setProps(next);
  }
  let propsEl = $state();
  const pd = listDrag({
    lists: () => [itemsOf(propsEl, '.list-item')],
    shape: () => `${file}|props|${props.length}`,
    ondrop: (d) => movePropertyTo(d.j, d.over.to),
    scroller: () => propsEl,
    grabbing: true,
    edgeScroll: true,
    swallowClick: true,
  });
  const pdrag = $derived(pd.drag);

  const addStore = createStore();
  addStore.load({ 'new-property.json': { label: '', type: 'text' } });
  const addLive = createLive(addStore);
  const addLabel = $derived(String(addLive.get('new-property.json', '/label') || ''));
  const addSchema = $derived({
    id: 'new-property',
    title: 'Add property',
    save: 'new-property.json',
    surface: 'inline',
    fields: [
      ...sourcePropertiesSchema.fields
        .filter((f) => f.pointer === '/label' || f.pointer === '/type')
        .map((f) => (f.pointer === '/type' ? { ...f, options: typeOptions('') } : f)),
      {
        type: 'hint',
        text: `Key ${propertyKeyOf(addLabel, keys)} · fixed once added, templates use it`,
      },
      { slot: 'addActions' },
    ],
  });
  const detailSchema = $derived(
    prop
      ? sourcePropertiesFormSchema(sid, propIndex, prop)
      : {
          id: 'source-properties',
          title: 'Properties',
          surface: 'inline',
          fields: [{ slot: 'head' }],
        },
  );
</script>

{#if pane === 'list'}
  <header class="row source-properties__list-head">
    <span class="source-properties__count"
      >{props.length}
      {props.length === 1 ? 'property' : 'properties'}<InfoHelp label="About properties"
        ><b>Properties</b>: what every item of this source has, such as a title, an image or a
        price. A property’s key is made from its label when it is added and fixed after: templates
        use it. Drag a list item’s grip to change the order the editor shows them in.</InfoHelp
      ></span
    >
    <Button icon="plus" disabled={adding || !hasSchema} onclick={() => (adding = true)}>Add</Button>
  </header>
  {#if !hasSchema}
    <Hint>
      This source has no schema file: its properties are read from its items. A source made with New
      source has one.
    </Hint>
  {/if}
  {#if adding}
    <form class="source-properties__add" aria-label="Add property" onsubmit={addProperty}>
      <Form schema={addSchema} live={addLive} transient slots={{ addActions }}>
        {#snippet addActions()}
          <div class="source-properties__add-actions">
            <Button onclick={() => (adding = false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={!addLabel.trim()}>Add property</Button
            >
          </div>
        {/snippet}
      </Form>
    </form>
  {/if}
  <div class="list source-properties__list-items" role="list" bind:this={propsEl}>
    {#each props as f, i (f.key)}
      {@const lifted = pdrag?.moving && pdrag.j === i}
      <ListItem
        tone="dialog"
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
{:else}
  <Form schema={detailSchema} {live} at="sources" transient slots={{ head }}>
    {#snippet head()}
      {#if !prop}
        <Hint>No properties yet. Add one on the left.</Hint>
      {:else}
        <header class="source-properties__detail-head">
          <h4 class="source-properties__item-title">{prop.label || prop.key}</h4>
          {#if confirmingProp}
            <ConfirmRow
              message={`${plural(propUses, 'item')} ${propUses === 1 ? 'has' : 'have'} a ${prop.label || prop.key}. Remove it and its values?`}
              confirmLabel="Remove"
              oncancel={() => (confirmingProp = false)}
              onconfirm={removeProperty}
            />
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
      {/if}
    {/snippet}
  </Form>
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .source-properties__add {
    @include stack(var(--space-3));
    margin-bottom: var(--space-3);
    padding: var(--space-3);
    border-radius: var(--radius-lg);
    background: var(--c-surface-2);
  }

  .source-properties__add-actions {
    @include row(var(--space-2));
    justify-content: flex-end;
  }

  .source-properties__count {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
  }

  .source-properties__list-head {
    justify-content: space-between;
    padding: 0 var(--space-2) var(--space-3);
    @include muted;
    @include heading-caps;
  }

  .source-properties__list-items {
    gap: var(--space-1);
  }

  .source-properties__detail-head {
    @include row(var(--space-3));
    min-height: var(--size-control);

    .source-properties__item-title {
      flex: 1;
      min-width: 0;
      @include heading-caps;
    }
  }

  .source-properties__item-title {
    margin: 0;
    @include heading-caps;
    color: var(--c-text);
  }
</style>
