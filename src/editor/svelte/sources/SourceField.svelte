<script>
  import Button from '../controls/Button.svelte';
  import Field from '../fields/Field.svelte';
  import { schemaFor } from './source-items.js';
  import { editorName, itemCount } from '../../lib/editor-name.js';
  import { sourceFile } from '../../../render/content/files.js';
  import { fallback, thumbUrl } from '../state/media.svelte.js';
  import { openItemDialog } from '../dialogs/dialogs.svelte.js';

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
  const label = $derived(ownLabel || (items_ ? 'Source item' : 'Source list'));
  const current = $derived(items_ ? value?.source || '' : value || '');
  const uid = $props.id();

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

  const open = () =>
    openItemDialog({ mode, value, none, sourceIds, itemsOf, nameOf, onpick, onsource, label });
</script>

<Field {label} {unsaved} bare>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class={['source-field', !card && 'is-empty']} onclick={() => open()}>
    <button
      type="button"
      class="source-field__main"
      aria-haspopup="dialog"
      aria-describedby="{uid}-label"
      title={items_ ? 'Pick the item this widget shows' : 'Pick the source list'}
      onclick={(e) => (e.stopPropagation(), open())}
    >
      {#if image}
        <img class="source-field__tile" src={thumbUrl(image)} alt="" {@attach fallback(image)} />
      {:else}
        <span class="source-field__tile" aria-hidden="true">
          <i class="fa-solid fa-{!card ? 'plus' : items_ ? 'database' : 'table-cells'}"></i>
        </span>
      {/if}
      <span class="source-field__text">
        <span class="field__label source-field__label" id="{uid}-label">{label}</span>
        <span class="source-field__name">{card ? card.name : items_ ? 'No item' : (none ?? 'No list')}</span>
        {#if card}<span class="source-field__meta">{card.meta}</span>{/if}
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
  @use '../../styles/mixins' as *;

  .source-field {
    @include row(var(--space-3));
    min-width: 0;
    padding: var(--space-2);
    border-radius: var(--radius-md);
    background: var(--field-bg);
    cursor: pointer;

    &:hover {
      background: var(--field-hover);
    }
  }

  .source-field__main {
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

  .source-field__tile {
    display: grid;
    flex: none;
    place-items: center;
    width: var(--size-row);
    height: var(--size-row);
    border-radius: var(--radius-md);
    background: var(--field-tile);
    color: var(--c-accent);
    font-size: var(--fs-lg);
    object-fit: cover;

    .is-empty & {
      color: var(--c-text-faint);
    }
  }

  .source-field__text {
    display: grid;
    min-width: 0;
    line-height: var(--lh-16);
  }

  .source-field__label {
    @include row(var(--space-2));
    @include muted;
    color: var(--c-text-quiet);
  }

  .source-field__label,
  .source-field__name,
  .source-field__meta {
    @include ellipsis;
  }

  .source-field__name {
    color: var(--c-text-strong);
    font-size: var(--fs-base);
    font-weight: var(--fw-medium);

    .is-empty & {
      color: var(--c-text-quiet);
      font-weight: var(--fw-regular);
    }
  }

  .source-field__meta {
    @include muted;
    color: var(--c-text-quiet);

    .is-empty & {
      white-space: normal;
    }
  }
</style>
