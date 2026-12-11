<script>
  import Input from '../controls/Input.svelte';
  import { plural } from '../../lib/format.js';
  import Button from '../controls/Button.svelte';
  import { tick } from 'svelte';
  import Field from '../fields/Field.svelte';
  import InfoHelp from '../controls/InfoHelp.svelte';
  import ListItemRow from '../controls/ListItemRow.svelte';
  import { listDrag, rowsOf } from '../controls/list-drag.svelte.js';
  import { moveAt, movedIndex } from '../../lib/reorder.js';
  import { schemaFile, sourceIdOf } from '../../../render/files.js';
  import { PROPERTY_TYPE_NAMES, propertyKeyOf, propertyUses, withoutProperty } from '../../lib/source-edit.js';
  import { pad } from './source-items.js';
  import Hint from '../controls/Hint.svelte';

  let {
    pane,
    live,
    file,
    dialog,
    narrow,
    openDetail,
    propAt = $bindable(),
    adding = $bindable(),
    newLabel = $bindable(),
    newType = $bindable(),
    confirmingProp = $bindable(),
  } = $props();

  const list = $derived(live.current(file)?.items);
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
    lists: () => [rowsOf(propsEl, '.list-item-row')],
    shape: () => `${file}|props|${props.length}`,
    ondrop: (d) => movePropertyTo(d.j, d.over.to),
    scroller: () => propsEl,
    grabbing: true,
    edgeScroll: true,
    swallowClick: true,
  });
  const pdrag = $derived(pd.drag);
</script>

{#if pane === 'list'}
            <header class="row source-properties__list-head">
              <span class="source-properties__count"
                >{props.length}
                {props.length === 1 ? 'property' : 'properties'}<InfoHelp label="About properties"
                  ><b>Properties</b>: what every item of this source has, such as a title, an image
                  or a price. A property’s key is made from its label when it is added and fixed
                  after: templates use it. Drag a row’s grip to change the order the editor shows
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
              <form class="source-properties__add" aria-label="Add property" onsubmit={addProperty}>
                <Field label="Label" wrap>
                  <Input
                    bind:value={newLabel}
                    aria-label="Property label"
                    placeholder="From price"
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
                <div class="source-properties__add-actions">
                  <Button onclick={() => ((adding = false), (newLabel = ''))}>Cancel</Button>
                  <Button type="submit" variant="primary" disabled={!newLabel.trim()}
                    >Add property</Button
                  >
                </div>
              </form>
            {/if}
            <div class="list source-properties__list-items" role="list" bind:this={propsEl}>
              {#each props as f, i (f.key)}
                {@const lifted = pdrag?.moving && pdrag.j === i}
                <ListItemRow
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
            {#if !prop}
              <Hint>No properties yet. Add one on the left.</Hint>
            {:else}
              <header class="source-properties__detail-head">
                <h4 class="source-properties__item-title">{prop.label || prop.key}</h4>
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

  // the count and its (i): the row spaces them (8px)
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
