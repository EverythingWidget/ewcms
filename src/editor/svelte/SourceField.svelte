<!--
  A source field (always a whole row of its field grid), labelled "Source list" (mode source)
  or "Source item" (mode item): its label, what it is set to (read only) and a button that opens
  the item modal (ItemModal.svelte, openItemModal in modals.svelte.js) to pick it. Every
  source-using widget has one (WidgetInspector.svelte, GroupFields.svelte).
    mode      'item'   a widget's item, { source, id } or null: a source, then one of its items;
                       it shows "people.json · Eeliya Rasta" and opens on that source's items
              'source' a source id ('' or null: none): it stops at the sources, the current
                       one highlighted; it shows "people.json"
    value, unsaved (the unsaved dot after its label), none (the label of no value, null: none can't be
    picked), sourceIds, itemsOf(id) a source's items, nameOf(id, item) an item's name,
    onpick(value | undefined); onclear(): back to empty (the ✕ beside Change, when picked);
    store: the editor's store (the sources' schemas: a list's name, an
    item's image); label: its own label (a setting's, "Count of"), else by what it picks
    onsource(file, index): open Sources (SourcesModal.svelte); the item modal's edit
              buttons open it on top of that modal, which is there again when it closes.
              This field itself only changes the pick (the right-left button); editing a
              source happens in the Sources explorer.
-->
<script>
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import { schemaFor } from './source-items.js';
  import { editorName, itemCount } from '../lib/editor-name.js';
  import { sourceFile } from '../../render/files.js';
  import { fallback, thumbUrl } from './media.svelte.js';
  import { openItemModal } from './modals.svelte.js';

  let {
    mode = 'item',
    value,
    unsaved = false,
    none = 'None',
    sourceIds,
    itemsOf,
    nameOf = () => '',
    onpick,
    onsource,
    onclear = null,
    store = null,
    label: ownLabel = '',
  } = $props();

  const items_ = $derived(mode === 'item');
  // always named by what it picks: a whole list, or one item of one
  const label = $derived(ownLabel || (items_ ? 'Source item' : 'Source list'));
  const current = $derived(items_ ? value?.source || '' : value || '');
  const uid = $props.id();

  // the card: a list's name and count, or an item's name and image (its first image property)
  const schema = $derived(current && store ? schemaFor(store, sourceFile(current)) : null);
  const picked = $derived(
    items_ && current ? (itemsOf(current).find((i) => i?.id === value?.id) ?? null) : null,
  );
  const image = $derived.by(() => {
    const fs = schema?.properties || [];
    for (const f of fs.filter((f) => f.type === 'image'))
      if (typeof picked?.[f.key] === 'string' && picked[f.key]) return picked[f.key];
    for (const f of fs.filter((f) => f.type === 'images'))
      if (Array.isArray(picked?.[f.key]) && picked[f.key][0]) return picked[f.key][0];
    return '';
  });
  const card = $derived(
    !current
      ? null
      : items_
        ? { name: picked ? nameOf(current, picked) : 'Missing item', meta: editorName(current) }
        : {
            name: editorName(current),
            meta: itemCount(itemsOf(current).length),
          },
  );

  /** The item modal, on the current source's items (a widget's item), else on the sources. */
  const open = () =>
    openItemModal({ mode, value, none, sourceIds, itemsOf, nameOf, onpick, onsource, label });
</script>

<Field {label} {unsaved} bare>
  <!-- a click anywhere on the card opens the item modal; the keyboard has its main button -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class={['sc', !card && 'is-empty']} onclick={() => open()}>
    <button
      type="button"
      class="sc__main"
      aria-haspopup="dialog"
      aria-describedby="{uid}-label"
      title={items_ ? 'Pick the item this widget shows' : 'Pick the source list'}
      onclick={(e) => (e.stopPropagation(), open())}
    >
      {#if image}
        <img class="sc__tile" src={thumbUrl(image)} alt="" {@attach fallback(image)} />
      {:else}
        <span class="sc__tile" aria-hidden="true">
          <i class="fa-solid fa-{!card ? 'plus' : items_ ? 'database' : 'table-cells'}"></i>
        </span>
      {/if}
      <span class="sc__text">
        <span class="sc__label" id="{uid}-label">{label}</span>
        <span class="sc__name">{card ? card.name : items_ ? 'No item' : (none ?? 'No list')}</span>
        {#if card}<span class="sc__meta">{card.meta}</span>{/if}
      </span>
    </button>
    <Button
      variant="ghost"
      icon="right-left"
      aria-label={items_ ? 'Change the source item' : 'Change the source list'}
      tabindex="-1"
      onclick={(e) => (e.stopPropagation(), open())}
    />
    {#if card && onclear}
      <!-- like the image card's ✕: back to none -->
      <Button
        variant="ghost"
        icon="xmark"
        aria-label={items_ ? 'Clear the item' : 'Clear the source list'}
        onclick={(e) => (e.stopPropagation(), onclear())}
      />
    {/if}
  </div>
</Field>

<style lang="scss">
  @use '../styles/mixins' as *;

  // the card: [ tile | label / name / meta | Change (right-left) | ✕ ], styled as an input (its
  // background, line and 8px corners); empty or filled the same height (the 48px tile, the
  // text 3 x 16px at most)
  .sc {
    @include row(var(--space-3));
    min-width: 0;
    padding: var(--space-2);
    border-radius: var(--radius-md);
    background: var(--field-bg);
    box-shadow: inset 0 0 0 1px var(--c-line);
    cursor: pointer;

    &:hover {
      background: var(--field-hover);
    }
  }

  // the tile and the text: the keyboard's button
  .sc__main {
    @include row(var(--space-3));
    flex: 1;
    min-width: 0;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;

    &:focus-visible {
      @include focus-ring;
    }
  }

  .sc__tile {
    display: grid;
    flex: none;
    place-items: center;
    width: 48px;
    height: 48px;
    border-radius: var(--radius-md);
    background: var(--field-tile);
    color: var(--c-accent);
    font-size: var(--fs-lg);
    object-fit: cover;

    .is-empty & {
      color: var(--c-text-faint);
    }
  }

  .sc__text {
    display: grid;
    min-width: 0;
    line-height: 16px;
  }

  // (unsaved: the dot after it, editor.scss)
  .sc__label {
    @include row(var(--space-2));
    @include muted;
    color: var(--text-quiet);
  }

  .sc__label,
  .sc__name,
  .sc__meta {
    @include ellipsis;
  }

  .sc__name {
    color: var(--c-text-strong);
    font-size: var(--fs-base);
    font-weight: 500;

    .is-empty & {
      color: var(--c-text-muted);
      font-weight: 400;
    }
  }

  .sc__meta {
    @include muted;
    color: var(--text-quiet);

    .is-empty & {
      white-space: normal;
    }
  }
</style>
