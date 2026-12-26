<script>
  import Button from '../controls/Button.svelte';
  import Hint from '../controls/Hint.svelte';
  import { sourceIdOf } from '../../../render/content/files.js';
  import { parse } from '../../lib/pointer.js';
  import { sectionSummary } from '../../lib/item-section.js';
  import { ui } from '../state/ui.svelte.js';

  let { live, f } = $props();

  const parts = $derived(parse(f.ptr));
  const index = $derived(Number(parts[1]) || 0);
  const key = $derived(parts[2] || f.key || '');
  const item = $derived(live.current(f.file)?.items?.[index]);
  const section = $derived(item?.[key]);
  const summary = $derived(sectionSummary(section));
  const source = $derived(sourceIdOf(f.file));

  function editOnPage() {
    ui.openItemSection?.(source, item?.id, key);
  }
</script>

<div class="section-property" data-edit={f.edit}>
  <span class="section-property__label">{f.label}</span>
  <div class="section-property__row">
    <span class="section-property__tile" aria-hidden="true">
      <i class="fa-solid fa-object-group"></i>
    </span>
    <span class="section-property__text">
      <span class="section-property__count">{summary.count}</span>
      {#if summary.names}<span class="section-property__names">{summary.names}</span>{/if}
    </span>
    <Button variant="ghost" icon="pen-to-square" onclick={editOnPage}>Edit on page</Button>
  </div>
  <Hint>Opens this item's page with only this section editable.</Hint>
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .section-property {
    @include stack(var(--space-2));
  }

  .section-property__label {
    color: var(--c-text-quiet);
    font-size: var(--fs-sm);
  }

  .section-property__row {
    @include row(var(--space-3));
    align-items: center;
    min-height: var(--size-row);
    padding: var(--space-2);
    border-radius: var(--radius-md);
    background: var(--c-card);
  }

  .section-property__tile {
    display: grid;
    place-items: center;
    flex: none;
    width: var(--size-row);
    height: var(--size-row);
    border-radius: var(--radius-sm);
    background: var(--c-bg);
    color: var(--c-text);
    font-size: var(--size-label);
  }

  .section-property__text {
    @include stack(0);
    flex: 1;
    min-width: 0;
  }

  .section-property__count {
    color: var(--c-text-strong);
    font-weight: var(--fw-medium);
  }

  .section-property__names {
    @include ellipsis;
    color: var(--c-text-quiet);
    font-size: var(--fs-sm);
  }
</style>
