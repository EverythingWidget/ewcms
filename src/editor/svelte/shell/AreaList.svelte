<script>
  import ListItemRow from '../controls/ListItemRow.svelte';
  import { GROUPS, menuOf, opensIn } from '../../areas.js';
  import { applyPlace, parseAt } from '../state/at.js';
  import { ui } from '../state/ui.svelte.js';
  import { media, isR2 } from '../state/media.svelte.js';
  import { sourceIdOf } from '../../../render/files.js';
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
    if (how === 'panel') actions.setPanel(area.id);
    else if (how === 'place') {
      const place = parseAt(area.opens.at);
      actions.setPanel(place.panel);
      applyPlace(place);
    } else area.opens?.window?.();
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
</section>

{#snippet list(areas)}
  {@const rows = areas.filter((a) => opensIn(a) !== 'window')}
  {@const windows = areas.filter((a) => opensIn(a) === 'window')}
  <div class="area-list__rows">
    {#if rows.length}
      <ul class="area-list">
        {#each rows as area (area.id)}<li>{@render card(area)}</li>{/each}
      </ul>
    {/if}
    {#if windows.length}
      <ul class="area-list__window">
        {#each windows as area (area.id)}<li>{@render card(area)}</li>{/each}
      </ul>
    {/if}
  </div>
{/snippet}

{#snippet card(area)}
  {@const win = opensIn(area) === 'window'}
  <ListItemRow
    icon={area.icon}
    name={area.label}
    meta={area.subtitle(counts)}
    go={!win}
    soon={area.status === 'soon'}
    update={!!area.highlight?.(counts)}
    data-area={area.id}
    aria-haspopup={win ? 'dialog' : undefined}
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

  .area-list__rows {
    @include stack(var(--space-3));
  }

  .area-list {
    @include stack(var(--space-1));
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .area-list__window {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
