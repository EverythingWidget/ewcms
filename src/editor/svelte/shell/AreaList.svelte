<script>
  import ListItemRow from '../controls/ListItemRow.svelte';
  import { AREAS, opensIn } from '../../areas.js';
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

  const rows = AREAS.filter((a) => opensIn(a) !== 'window');
  const windows = AREAS.filter((a) => opensIn(a) === 'window');

  function open(area) {
    if (area.status !== 'ready') return;
    if (opensIn(area) === 'panel') actions.setPanel(area.id);
    else area.opens?.window?.();
  }
</script>

<section class="app__body" aria-label="Areas">
  <ul class="area-list">
    {#each rows as area (area.id)}<li>{@render card(area)}</li>{/each}
  </ul>
  {#if windows.length}
    <ul class="area-list__window">
      {#each windows as area (area.id)}<li>{@render card(area)}</li>{/each}
    </ul>
  {/if}
</section>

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
