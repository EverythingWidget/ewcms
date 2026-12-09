<!--
  The Sections & Widgets tab's toolbar for the selected section card (ui.selSection), a row
  right under the tab line, outside the scrolling body (it never scrolls away and, with no
  fill of its own, never covers the panel's inset border), its line under it as the tab line's:
    [ Section 2                 +  gear  ↑  ↓  trash  ⋯ ]
  its name on the left in its own casing (the typed name, else "Section N"; not uppercased as
  a widget's type is: .stb__name), then + (Add widget to this section: onadd(at)), the same
  32px icon button in the same place as on one widget's toolbar (six buttons each), so nothing
  moves when the selection switches between a section and a widget.
  gear: the section's settings pop-up (onsection, as a double click on its card; pressed while
  it is open, a press again closes it); ↑ / ↓ move it (off
  on the first / last); trash deletes it at once (one undo step brings it back); ⋯ a menu in the
  top layer: Hide / Show section, Duplicate. + is off while the section is hidden.
  Two or more sections selected (ui.selSections: Ctrl/Cmd or Shift click on their cards):
    [ 3 sections                                       trash ]
  Delete removes them all, one undo step.
  No section selected: "Select a section…" (muted) instead, the row's height the same.
  Two or more widgets selected (ui.multi, multi-select.js): widget mode, what they share:
    [ 3 widgets                 eye  copy  layer↓  layer↑  trash ]
  each one undo step for all of them (Delete too: undo brings them back); the same 40px row.
  One widget selected (ui.widget): Add widget (to its section), its actions, as its row had
  them, and its settings:
    [ Button             +  gear  locate  eye  copy  trash ]
  gear: its pop-up (as a double click on it, ui.popup). Its layer: in the pop-up, keys [ ].
    live, file, bridge, onsection(id), onadd(at)
  A synced section on a page (s.synced: locked) has no + or gear (it is edited in its own view)
  and no Duplicate (it is on a page once); in its own view (a synced file) its one section can't
  be deleted, hidden (that is per page) or duplicated.
    addOnly    when no widget is selected, only the Add widget control (a template: no
              section gear, move, delete, or ⋯). A selected widget still has the same
              actions as on a page (gear, locate, eye, copy, trash).
-->
<script>
  import Button from './Button.svelte';
  import Popover from './Popover.svelte';
  import { undoToast } from './toasts.svelte.js';
  import { ui, selectWidgets, selectSection, openPopup } from './ui.svelte.js';
  import { locate } from '../reveal.js';
  import { shownRows } from '../shown-rows.js';
  import { widgetType } from '../../widgets/index.js';
  import { docKindOf, syncedFile } from '../../render/files.js';
  import { openMakeSynced } from './modals.svelte.js';
  import {
    duplicateSection,
    duplicateWidgets,
    layerWidgets,
    moveSection,
    removeSections,
    removeWidgets,
    showWidgets,
    toggleSection,
  } from '../layout-ops.js';

  let { live, file, bridge, onsection, onadd, addOnly = false } = $props();

  const sections = $derived.by(() => {
    const list = live.current(file)?.sections;
    return Array.isArray(list) ? list : [];
  });
  const at = $derived(ui.selSection ? sections.findIndex((s) => s?.id === ui.selSection) : -1);
  const s = $derived(at < 0 ? null : sections[at]);
  const title = $derived(
    s?.synced
      ? `Synced · ${live.get(syncedFile(s.synced), '/name') || s.synced}`
      : (s && typeof s.name === 'string' && s.name.trim()) || `Section ${at + 1}`,
  );
  const on = $derived(s?.enabled !== false);
  // a synced section on a page: locked; a synced section's own view: its one section stays
  const locked = $derived(!!s?.synced);
  const syncedView = $derived(docKindOf(file) === 'synced');
  // Make synced: a page's own section (not one already synced, not the footer's, not a synced
  // section's own view)
  const canMakeSynced = $derived(docKindOf(file) === 'page' && !locked);

  // ---- the ⋯ menu: a Popover (tip, align=end, 200px; flips up when there is no room below)
  let moreBtn = $state();
  let menuOpen = $state(false);
  function pick(act) {
    menuOpen = false;
    act();
  }
  const move = (to) => moveSection(live.store, file, at, to);
  // several sections selected: the ones still on the page
  const many = $derived(ui.selSections.filter((id) => sections.some((x) => x?.id === id)));
  function removeSelected(ids) {
    if (!removeSections(live.store, file, ids)) return;
    selectSection(null);
    undoToast(live.store, ids.length > 1 ? `${ids.length} sections deleted` : 'Section deleted');
  }

  // ---- widget mode: one widget selected, or several (all in one section)
  const group = $derived.by(() => {
    const ids = ui.multi.length > 1 ? ui.multi : ui.widget ? [ui.widget] : [];
    if (!ids.length) return null;
    for (const [k, sec] of sections.entries()) {
      const widgets = (sec?.widgets || []).filter((widget) => ids.includes(widget?.id));
      if (widgets.length) return { at: k, ids: widgets.map((widget) => widget.id), widgets };
    }
    return null;
  });
  const allOff = $derived(!!group?.widgets.every((widget) => widget?.config?.enabled === false));
  const run = (fn, ...rest) => group && fn(live.store, file, group.at, group.ids, ...rest);
  function removeGroup() {
    const what = one ? `${oneLabel} deleted` : `${group?.ids.length} widgets deleted`;
    if (!run(removeWidgets)) return;
    selectWidgets([]);
    undoToast(live.store, what);
  }
  const one = $derived(group?.ids.length === 1);
  const oneLabel = $derived(
    one ? widgetType(group.widgets[0]?.type)?.label || group.widgets[0]?.type || 'Widget' : '',
  );
  const them = $derived(one ? 'it' : 'them');
  function duplicateGroup() {
    if (!group) return;
    // the originals' rows as the preview shows them (an auto text's real height, a follower's row)
    const ids = sections[group.at]?.widgets?.map((w) => w?.id) || [];
    const shown = shownRows(bridge?.doc, ids);
    const shownPhone = shownRows(bridge?.doc, ids, { phone: true });
    const copies = run(duplicateWidgets, { shown, shownPhone });
    if (copies?.length) selectWidgets(copies);
  }
</script>

<div
  class="stb"
  role="toolbar"
  aria-label={group ? 'Selected widgets' : many.length > 1 ? 'Selected sections' : 'Section'}
>
  {#if group}
    <p class="stb__count">{one ? oneLabel : `${group.ids.length} widgets`}</p>
    <span class="stb__gap"></span>
    {#if one}
      <!-- Add widget next to a picked one too, not only on its section (F59) -->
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
        aria-label="Section settings of {oneLabel}"
        title="Section settings (or double-click it)"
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
    <!-- layers: several only (one widget's are in its pop-up, and keys [ ]) -->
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
    <Button
      variant="ghost"
      icon="plus"
      aria-haspopup="dialog"
      aria-label="Add widget"
      onclick={() => onadd(0)}>Add widget</Button
    >
  {:else if many.length > 1 && !group}
    <p class="stb__count">{many.length} sections</p>
    <span class="stb__gap"></span>
    <Button
      variant="ghost"
      icon="trash"
      aria-label="Delete {many.length} sections"
      onclick={() => removeSelected(many)}
    />
  {:else if s}
    <p class="stb__name" {title}>{title}</p>
    <span class="stb__gap"></span>
    <!-- the widget toolbar's + (same button, same place: six buttons on both) -->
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
    <span class="stb__more" bind:this={moreBtn}>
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
    <p class="stb__hint">Select a section…</p>
  {/if}
</div>

<!-- in the top layer (not cut by the panel); a click outside or Esc closes it -->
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
    <div class="more__list">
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
  @use '../styles/mixins' as *;

  // 40px (8 + 24 + 8) in both states; 12px edges as the body's; sits on the panel, no shade
  .stb {
    @include row(var(--space-1));
    flex: none;
    height: 40px;
    padding: 0 var(--space-3);
  }

  // the selected widgets' count, in the widgets' accent, as the hint's type
  .stb__count {
    margin: 0;
    color: var(--c-widget-accent);
    font-size: var(--fs-sm);
    letter-spacing: 0.1em;
    line-height: 24px;
    text-transform: uppercase;
  }

  // the selected section's name: .stb__count's type, in its own casing (not uppercased: a
  // widget's type stays IMAGE); a long one cut with …
  .stb__name {
    @include ellipsis;
    min-width: 0;
    margin: 0;
    color: var(--c-widget-accent);
    font-size: var(--fs-sm);
    letter-spacing: 0.1em;
    line-height: 24px;
  }

  .stb__gap {
    flex: 1;
  }

  .stb__hint {
    @include muted;
    margin: 0;
    font-size: var(--fs-sm);
    letter-spacing: 0.1em;
    line-height: 24px;
    text-transform: uppercase;
  }

  // the ⋯ trigger: wraps the button so Popover can anchor to an element
  .stb__more {
    display: inline-flex;
    flex: none;
  }

  // the ⋯ items: the shell is a Popover (tip, 200px, align=end); these rows stay here
  .more__list {
    @include stack(0);
  }
</style>
