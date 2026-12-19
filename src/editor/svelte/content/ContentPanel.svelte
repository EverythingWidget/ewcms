<script>
  import BusyIndicator from '../shell/BusyIndicator.svelte';
  import { tick, untrack } from 'svelte';
  import {
    ui,
    selectWidgets,
    openPopup,
    dismissWidgetPopup,
    autoPopup,
    openSectionPopup,
    closeSectionPopup,
    deselectSections,
    hooks,
    editComing,
    previewClicks,
    setMode,
  } from '../state/ui.svelte.js';
  import HeaderPart from './HeaderPart.svelte';
  import PageHead from './PageHead.svelte';
  import TemplatePanel from '../templates/TemplatePanel.svelte';
  import PagesList from './PagesList.svelte';
  import PageMotionPanel from './PageMotionPanel.svelte';
  import PageStylePanel from './PageStylePanel.svelte';
  import Tabs from '../controls/Tabs.svelte';
  import WidgetPopup from '../widgets/WidgetPopup.svelte';
  import { createPopup } from '../../lib/widget-popup.js';
  import SectionPopup from '../sections/SectionPopup.svelte';
  import SectionsList from '../sections/SectionsList.svelte';
  import SectionToolbar from '../sections/SectionToolbar.svelte';
  import { locate } from '../../overlay/reveal.js';
  import { openSources, openWidgets } from '../dialogs/dialogs.svelte.js';
  import { allFields, contentGroups, groupFor } from '../fields/content-groups.js';
  import { splitEdit } from '../../../render/helpers.js';
  import { parse } from '../../lib/pointer.js';
  import { targetFile } from '../../overlay/layout-sync.js';
  import { WIDGET_TYPES } from '../../../widgets/index.js';
  import { addWidget, ownPhoneLayoutOf } from '../../overlay/layout-ops.js';
  import { shownRowsBoth } from '../../overlay/shown-rows.js';
  import { swapView } from '../../lib/slide.js';
  import { partOf } from '../../areas.js';
  import Hint from '../controls/Hint.svelte';

  let { live, bridge, actions } = $props();

  let view = $state();

  const groups = $derived.by(() => {
    ui.previewVersion;
    return live.read((store) => contentGroups(store, bridge, ui.target));
  });
  const busy = $derived.by(() => {
    ui.previewVersion;
    return ui.target.id !== 'header' && !bridge.doc;
  });
  const file = $derived.by(() => {
    ui.previewVersion;
    return targetFile(ui.target, bridge.doc);
  });
  const sections = $derived.by(() => {
    const list = file && live.current(file)?.sections;
    return Array.isArray(list) ? list : [];
  });
  const popG = $derived(
    (file && ui.popup && groups.find((g) => g.widget && g.id === ui.widget)) || null,
  );
  const popup = createPopup();
  const popSection = $derived(
    !ui.widget &&
      ui.section &&
      ui.section === ui.selSection &&
      sections.some((s) => s?.id === ui.section)
      ? ui.section
      : null,
  );
  $effect(() => {
    if (ui.section && !popSection && !ui.widget && file) untrack(closeSectionPopup);
  });
  const sourceIds = $derived(live.sources);

  const TABS = [
    ['sections', 'Sections'],
    ['motion', 'Page motion'],
    ['style', 'Style'],
  ];
  const isPage = $derived(!!file && ui.target.kind === 'page');
  const isHeader = $derived(ui.target?.id === 'header');
  const HEADER_TABS = [
    ['menu', 'Menu'],
    ['elements', 'Elements'],
    ['style', 'Style'],
  ];
  const headerTab = $derived.by(() => {
    const v = isHeader && ui.sections.headertab;
    return HEADER_TABS.some(([t]) => t === v) ? v : 'menu';
  });
  function pickHeaderTab(v) {
    ui.sections.headertab = v;
  }
  const tab = $derived.by(() => {
    const v = isPage && ui.sections[`pagetab:${file}`];
    return TABS.some(([t]) => t === v) ? v : 'sections';
  });
  const shownTab = $derived(tab);
  function pickTab(v) {
    if (ui.section && v !== 'sections') closeSectionPopup();
    ui.sections[`pagetab:${file}`] = v;
    actions.setPageTab(v);
  }
  const MOTION_TABS = ['motion'];
  $effect(() => {
    const listing = ui.mode === 'browse' || ui.target.kind !== 'page';
    const f = file;
    const kept = tab;
    untrack(() => {
      if (listing) {
        if (ui.pageTab !== null) actions.setPageTab(null);
      } else if (f && MOTION_TABS.includes(ui.pageTab) && !MOTION_TABS.includes(kept)) {
        ui.sections[`pagetab:${f}`] = ui.pageTab;
      } else if (f && ui.pageTab !== kept) actions.setPageTab(kept);
    });
  });
  const tabsId = $props.id();

  const onsource = (file, index, edit) => openSources({ file, index, edit });
  const itemOf = (f) => Number(parse(f.ptr)[0]) || 0;

  function openLibrary(name = '') {
    ui.library = { name };
    actions.setPanel('animations');
  }

  function openWidget(id) {
    selectWidgets([id]);
    openPopup();
  }
  function enterSection(id) {
    if (ui.section === id) return void closeSectionPopup();
    locate(bridge, id);
    openSectionPopup(id);
  }
  const CONTROLS = 'a, button, input, select, textarea, label, [contenteditable], [role="menu"]';
  function deselect(e) {
    if (!ui.selSection || e.target.closest?.(`.card, ${CONTROLS}`)) return;
    deselectSections();
  }

  const types = $derived(
    Object.values(WIDGET_TYPES).map(({ type, label, icon, line, sketch }) => ({
      value: type,
      label,
      icon,
      line,
      sketch,
    })),
  );
  // first the preview catches up with the last edits, so the new widget goes below their rendered height, not a stale one
  const addTo = (at, type) =>
    editComing(async () => {
      await hooks.settled();
      const section = live.store.current[file]?.sections?.[at];
      const measured = await shownRowsBoth(
        bridge?.doc,
        (section?.widgets || []).map((widget) => widget.id),
        { phoneToo: ownPhoneLayoutOf(section) },
      );
      const id = addWidget(live.store, file, at, type, measured).id;
      selectWidgets([id]);
      autoPopup();
      await hooks.settled();
      hooks.reveal(id);
      // the picker's search must not keep the keys: Enter starts Edit text
      bridge?.doc?.defaultView?.focus();
    });

  async function reveal(edit) {
    await tick();
    const group = groups.find((g) => allFields(g).some((f) => f.edit === edit));
    if (!group) {
      if (ui.target?.kind === 'item-template') {
        if (ui.widget) autoPopup();
        return;
      }
      const { file, ptr } = splitEdit(edit);
      if (groupFor(live.store, { file, ptr })?.id.startsWith('source:'))
        return openSources({ file, index: itemOf({ ptr }), edit });
    } else {
      if (isPage && tab !== 'sections') pickTab('sections');
      if (!(ui.popup && ui.widget === group.id)) {
        selectWidgets([group.id]);
        autoPopup();
      }
    }
    await tick();
    document
      .querySelector(`.settings-popup [data-edit="${CSS.escape(edit)}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  const browsing = $derived(ui.mode === 'browse' && !partOf(ui.panel));
  let listOpen = untrack(() => browsing);
  $effect.pre(() => {
    const now = browsing;
    untrack(() => {
      if (now === listOpen) return;
      listOpen = now;
      const play = swapView(view);
      tick().then(() => play(now ? -1 : 1));
    });
  });

  $effect(() => {
    const { edit, quiet } = ui.selection || {};
    if (!edit || quiet) return;
    untrack(() => setMode('edit'));
    reveal(edit);
  });
  $effect(() => {
    if (ui.widget) untrack(() => setMode('edit'));
  });
  const pickWidget = (at) => openWidgets({ at, types, onpick: (type, to) => addTo(to, type) });
</script>

<div class="content-panel__view" bind:this={view}>
  {#if browsing}
    <section class="app__body">
      <PagesList {live} {actions} />
    </section>
  {:else if ui.target?.kind === 'item-template'}
    <PageHead {live} {actions} />
    <TemplatePanel {live} {bridge} />
  {:else}
    <PageHead {live} {actions} />
    {#if isPage}
      <Tabs
        tabs={TABS}
        value={shownTab}
        onpick={pickTab}
        label="Page"
        class="page-tabs"
        id={tabsId}
        panel="{tabsId}-panel"
      />
    {:else if isHeader}
      <Tabs
        tabs={HEADER_TABS}
        value={headerTab}
        onpick={pickHeaderTab}
        label="Header"
        class="page-tabs"
        id={tabsId}
        panel="{tabsId}-panel"
      />
    {/if}
    {#if file && !busy && shownTab === 'sections'}
      <SectionToolbar {live} {file} {bridge} onsection={enterSection} onadd={pickWidget} />
    {/if}
    <section
      class="app__body"
      id="{tabsId}-panel"
      role={isPage || isHeader ? 'tabpanel' : undefined}
      aria-labelledby={isPage
        ? `${tabsId}-${shownTab}`
        : isHeader
          ? `${tabsId}-${headerTab}`
          : undefined}
      onclick={shownTab === 'sections' ? deselect : undefined}
    >
      {#if busy}
        <BusyIndicator />
      {:else if file && shownTab === 'sections'}
        <div class="content-panel__list">
          <SectionsList
            {live}
            {bridge}
            {file}
            onopen={openWidget}
            onsection={openSectionPopup}
            onadd={pickWidget}
            motion={isPage}
            onlibrary={openLibrary}
          />
        </div>
      {:else}
        {#if isPage && shownTab === 'motion'}
          <PageMotionPanel {live} {actions} {file} />
        {:else if isPage && shownTab === 'style'}
          <PageStylePanel {live} {file} />
        {:else if ui.target.id === 'header'}
          <HeaderPart {live} {actions} tab={headerTab} />
        {:else}
          <Hint>No editable content here.</Hint>
        {/if}
      {/if}
    </section>
  {/if}
</div>

{#if popSection && file && !browsing && previewClicks() === 'arrange'}
  <SectionPopup {live} {bridge} {file} id={popSection} {popup} onclose={closeSectionPopup} />
{/if}

{#if popG && !browsing}
  <WidgetPopup
    g={popG}
    {live}
    {bridge}
    {sourceIds}
    {onsource}
    {popup}
    onclose={dismissWidgetPopup}
  />
{/if}

<style lang="scss">
  .content-panel__view {
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: clip;
    position: relative;
  }

  :global(.page-tabs) {
    flex: none;
    padding: 0;
  }

  .content-panel__list {
    display: flex;
    flex: 1 0 auto;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }
</style>
