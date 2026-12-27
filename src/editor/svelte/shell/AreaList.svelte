<script>
  import ListItem from '../controls/ListItem.svelte';
  import { GROUPS, menuOf, opensIn } from '../../areas.js';
  import { applyPlace, parseAt } from '../state/at.js';
  import { ui, openCustomCss, closeCustomCss } from '../state/ui.svelte.js';
  import { CUSTOM_CSS, sourceIdOf } from '../../../render/content/files.js';
  import CustomCssPopup from '../theme/CustomCssPopup.svelte';
  import { media, isR2 } from '../state/media.svelte.js';
  import { pageIds } from '../../lib/pages.js';
  import { upd, highlighted } from '../state/update.svelte.js';

  let { live, actions } = $props();

  const counts = $derived.by(() => {
    const files = live.files;
    const sources = Object.keys(files).filter((f) => sourceIdOf(f));
    return {
      pages: pageIds(files).length,
      images: Object.keys(media.images).filter(isR2).length + Object.keys(media.manifest).length,
      sources: sources.length,
      items: sources.reduce(
        (n, f) => n + (Array.isArray(files[f]?.items) ? files[f].items.length : 0),
        0,
      ),
      templates: ui.pages.filter((p) => p.kind === 'item-template').length,
      update: { ...upd.info, highlighted: highlighted() },
    };
  });

  function open(area) {
    if (area.status !== 'ready') return;
    const how = opensIn(area);
    if (how === 'popup') {
      if (ui.customCss) closeCustomCss();
      else openCustomCss();
      return;
    }
    closeCustomCss();
    if (how === 'panel') actions.setPanel(area.id);
    else if (how === 'place') {
      const place = parseAt(area.opens.at);
      actions.setPanel(place.panel);
      applyPlace(place);
    } else area.opens?.dialog?.();
  }
</script>

<section class="app__body" aria-label="Areas">
  <div>
    {#each GROUPS as group (group.id)}
      <div class="area-list__group" role="group" aria-labelledby="area-list-{group.id}">
        <h2 class="area-list__head" id="area-list-{group.id}">{group.label}</h2>
        {@render list(menuOf(group.id))}
      </div>
    {/each}
    <div class="area-list__group">{@render list(menuOf(null))}</div>
  </div>
  <CustomCssPopup {live} />
</section>

{#snippet list(areas)}
  {@const cards = areas.filter((a) => opensIn(a) !== 'dialog')}
  {@const dialogs = areas.filter((a) => opensIn(a) === 'dialog')}
  <div class="area-list__cards">
    {#if cards.length}
      <ul class="area-list">
        {#each cards as area (area.id)}<li>{@render card(area)}</li>{/each}
      </ul>
    {/if}
    {#if dialogs.length}
      <ul class="area-list__dialog">
        {#each dialogs as area (area.id)}<li>{@render card(area)}</li>{/each}
      </ul>
    {/if}
  </div>
{/snippet}

{#snippet card(area)}
  {@const dlg = opensIn(area) === 'dialog'}
  <ListItem
    tone="area"
    icon={area.icon}
    name={area.label}
    meta={area.subtitle(counts)}
    go={!dlg}
    soon={area.status === 'soon'}
    update={!!area.highlight?.(counts)}
    selected={area.id === 'custom-css' && ui.customCss}
    unsaved={area.id === 'custom-css' && live.changed(CUSTOM_CSS, '')}
    data-area={area.id}
    data-popup-source={area.id === 'custom-css' ? 'custom-css' : undefined}
    aria-haspopup={dlg ? 'dialog' : area.id === 'custom-css' ? 'dialog' : undefined}
    onclick={() => open(area)}
  />
{/snippet}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .area-list__group {
    padding-top: var(--space-5);
  }

  .area-list__head {
    margin: 0 0 var(--space-2);
    color: var(--c-text-quiet);
    @include heading-caps;
  }

  .area-list__cards {
    @include stack(var(--space-3));
  }

  .area-list {
    @include stack(var(--space-1));
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .area-list__dialog {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
