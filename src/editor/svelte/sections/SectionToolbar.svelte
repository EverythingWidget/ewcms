<script>
  import Button from '../controls/Button.svelte';
  import Popover from '../controls/Popover.svelte';
  import { undoToast } from '../state/toasts.svelte.js';
  import { ui, selectWidgets, selectSection, openPopup } from '../state/ui.svelte.js';
  import { locate } from '../../overlay/reveal.js';
  import { shownRowsBoth } from '../../overlay/shown-rows.js';
  import { widgetType } from '../../../widgets/index.js';
  import { docKindOf, isFromRef, syncedFile } from '../../../render/content/files.js';
  import { fromLabel, shownSection } from '../../lib/item-section.js';
  import { openMakeSynced } from '../dialogs/dialogs.svelte.js';
  import {
    duplicateSection,
    duplicateWidgets,
    layerWidgets,
    moveSection,
    removeSections,
    removeWidgets,
    showWidgets,
    toggleSection,
  } from '../../overlay/layout-ops.js';

  let { live, file, bridge, onsection, onadd, addOnly = false, cardName = '' } = $props();

  const sections = $derived.by(() => {
    const list = live.current(file)?.sections;
    return Array.isArray(list) ? list : [];
  });
  const at = $derived(ui.selSection ? sections.findIndex((s) => s?.id === ui.selSection) : -1);
  const s = $derived.by(() => {
    live.current(file);
    return at < 0 ? null : shownSection(live.store, file, at) || sections[at];
  });
  const title = $derived(
    s?.synced
      ? `Synced · ${live.get(syncedFile(s.synced), '/name') || s.synced}`
      : isFromRef(sections[at]) && ui.editFrom !== sections[at].from?.property
        ? `Item · ${fromLabel(live.store, file, sections[at], ui.path)}`
        : (s && typeof s.name === 'string' && s.name.trim()) || `Section ${at + 1}`,
  );
  const on = $derived(s?.enabled !== false);
  const locked = $derived(
    !!sections[at]?.synced ||
      (isFromRef(sections[at]) && ui.editFrom !== sections[at].from?.property) ||
      (!!ui.editFrom && sections[at]?.from?.property !== ui.editFrom),
  );
  const syncedView = $derived(docKindOf(file) === 'synced');
  const canMakeSynced = $derived(docKindOf(file) === 'page' && !locked);

  let moreBtn = $state();
  let menuOpen = $state(false);
  function pick(act) {
    menuOpen = false;
    act();
  }
  const move = (to) => moveSection(live.store, file, at, to);
  const many = $derived(ui.selSections.filter((id) => sections.some((x) => x?.id === id)));
  function removeSelected(ids) {
    if (!removeSections(live.store, file, ids)) return;
    selectSection(null);
    undoToast(live.store, ids.length > 1 ? `${ids.length} sections deleted` : 'Section deleted');
  }

  const group = $derived.by(() => {
    const ids = ui.multi.length > 1 ? ui.multi : ui.widget ? [ui.widget] : [];
    if (!ids.length) return null;
    live.current(file);
    for (const [k] of sections.entries()) {
      const widgets = (shownSection(live.store, file, k)?.widgets || []).filter((widget) =>
        ids.includes(widget?.id),
      );
      if (widgets.length) return { at: k, ids: widgets.map((widget) => widget.id), widgets };
    }
    return null;
  });
  const allOff = $derived(!!group?.widgets.every((widget) => widget?.config?.enabled === false));
  const run = (fn, ...rest) => group && fn(live.store, file, group.at, group.ids, ...rest);
  async function removeGroup() {
    const what = one ? `${oneLabel} deleted` : `${group?.ids.length} widgets deleted`;
    const ids = shownSection(live.store, file, group.at)?.widgets?.map((w) => w?.id) || [];
    const shown = await shownRowsBoth(bridge?.doc, ids);
    if (!run(removeWidgets, shown)) return;
    selectWidgets([]);
    undoToast(live.store, what);
  }
  const one = $derived(group?.ids.length === 1);
  const oneLabel = $derived(
    one ? widgetType(group.widgets[0]?.type)?.label || group.widgets[0]?.type || 'Widget' : '',
  );
  const them = $derived(one ? 'it' : 'them');
  async function duplicateGroup() {
    if (!group) return;
    const ids = shownSection(live.store, file, group.at)?.widgets?.map((w) => w?.id) || [];
    const shown = await shownRowsBoth(bridge?.doc, ids);
    const copies = run(duplicateWidgets, shown);
    if (copies?.length) selectWidgets(copies);
  }
</script>

<div
  class="section-toolbar"
  role="toolbar"
  aria-label={group ? 'Selected widgets' : many.length > 1 ? 'Selected sections' : 'Section'}
>
  {#if group}
    <p class="section-toolbar__count">{one ? oneLabel : `${group.ids.length} widgets`}</p>
    {#if one}
      <Button
        variant="ghost"
        icon="plus"
        aria-label="Add widget to this section"
        title="Add widget to this section"
        aria-haspopup="dialog"
        onclick={() => onadd(addOnly ? 0 : group.at)}
      />
      <Button
        variant="ghost"
        icon="gear"
        aria-label="Widget settings of {oneLabel}"
        title="Widget settings (or double-click it)"
        onclick={openPopup}
      />
      <Button
        variant="ghost"
        icon="location-crosshairs"
        aria-label="Show it in the preview"
        onclick={() => locate(bridge, group.ids[0])}
      />
    {/if}
    <Button
      variant="ghost"
      icon={allOff ? 'eye-slash' : 'eye'}
      aria-label={allOff ? `Show ${them}` : `Hide ${them}`}
      title={allOff ? `Hidden: click to show ${them}` : `Visible: click to hide ${them}`}
      onclick={() => run(showWidgets, allOff)}
    />
    <Button variant="ghost" icon="copy" aria-label="Duplicate {them}" onclick={duplicateGroup} />
    {#if !one}
      <Button
        variant="ghost"
        icon="angles-down"
        aria-label="One layer down"
        onclick={() => run(layerWidgets, -1)}
      />
      <Button
        variant="ghost"
        icon="angles-up"
        aria-label="One layer up"
        onclick={() => run(layerWidgets, 1)}
      />
    {/if}
    <Button variant="ghost" icon="trash" aria-label="Delete {them}" onclick={removeGroup} />
  {:else if addOnly}
    <p class="section-toolbar__name">{cardName || 'Card'}</p>
    <Button
      variant="ghost"
      icon="plus"
      aria-haspopup="dialog"
      aria-label="Add widget"
      title="Add widget"
      onclick={() => onadd(0)}
    />
  {:else if many.length > 1 && !group}
    <p class="section-toolbar__count">{many.length} sections</p>
    <Button
      variant="ghost"
      icon="trash"
      aria-label="Delete {many.length} sections"
      onclick={() => removeSelected(many)}
    />
  {:else if s}
    <p class="section-toolbar__name" {title}>{title}</p>
    <Button
      variant="ghost"
      icon="plus"
      aria-label="Add widget to {title}"
      title="Add widget to this section"
      aria-haspopup="dialog"
      disabled={!on || locked}
      onclick={() => onadd(at)}
    />
    <Button
      variant="ghost"
      icon="gear"
      aria-label="Section settings of {title}"
      title="Section settings (or double-click it)"
      aria-pressed={ui.section === s.id}
      disabled={locked}
      onclick={() => onsection(s.id)}
    />
    <Button
      variant="ghost"
      icon="arrow-up"
      aria-label="Move {title} up"
      disabled={at === 0}
      onclick={() => move(at - 1)}
    />
    <Button
      variant="ghost"
      icon="arrow-down"
      aria-label="Move {title} down"
      disabled={at === sections.length - 1}
      onclick={() => move(at + 1)}
    />
    <Button
      variant="ghost"
      icon="trash"
      aria-label="Delete {title}"
      disabled={syncedView}
      onclick={() => removeSelected([s.id])}
    />
    <span class="section-toolbar__more" bind:this={moreBtn}>
      <Button
        variant="ghost"
        icon="ellipsis"
        aria-label="More for {title}"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        data-open={menuOpen || undefined}
        onclick={() => (menuOpen = !menuOpen)}
      />
    </span>
  {:else}
    <p class="section-toolbar__hint">Select a section…</p>
  {/if}
</div>

<Popover
  open={menuOpen}
  onclose={() => (menuOpen = false)}
  anchor={moreBtn}
  tip
  align="end"
  width={200}
  role="menu"
  label={title}
>
  {#if s}
    <div class="section-toolbar__more-list">
      <Button
        variant="ghost"
        role="menuitem"
        icon={on ? 'eye-slash' : 'eye'}
        disabled={syncedView}
        onclick={() => pick(() => toggleSection(live.store, file, at))}
        wide>{on ? 'Hide section' : 'Show section'}</Button
      >
      <Button
        variant="ghost"
        role="menuitem"
        icon="copy"
        disabled={locked || syncedView}
        title={locked ? 'A synced section is on a page once' : undefined}
        onclick={() => pick(() => duplicateSection(live.store, file, at))}
        wide>Duplicate</Button
      >
      {#if canMakeSynced}
        <Button
          variant="ghost"
          role="menuitem"
          icon="link"
          aria-haspopup="dialog"
          onclick={() => pick(() => openMakeSynced({ file, at }))}
          wide>Make synced…</Button
        >
      {/if}
    </div>
  {/if}
</Popover>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .section-toolbar {
    @include row(var(--space-1));
    flex: none;
    height: 40px;
    padding: 0 var(--space-3);
  }

  .section-toolbar__count {
    margin: 0;
    color: var(--c-widget-accent);
    @include heading-caps;
    line-height: var(--lh-24);
  }

  .section-toolbar__name {
    @include ellipsis;
    min-width: 0;
    margin: 0;
    color: var(--c-widget-accent);
    font-size: var(--fs-sm);
    letter-spacing: var(--ls-10);
    line-height: var(--lh-24);
  }

  .section-toolbar__name + :global(*),
  .section-toolbar__count + :global(*) {
    margin-inline-start: auto;
  }

  .section-toolbar__hint {
    @include muted;
    margin: 0;
    @include heading-caps;
    line-height: var(--lh-24);
  }

  .section-toolbar__more {
    display: inline-flex;
    flex: none;
  }

  .section-toolbar__more-list {
    @include stack(0);
  }
</style>
