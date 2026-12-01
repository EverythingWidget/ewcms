<!--
  The Pages area (ui.panel 'pages'): the pages list (PagesList.svelte, browse: ui.mode), or the page in the
  preview or a site part (edit) (the Header: HeaderPart.svelte; the Footer; an item template:
  TemplatePanel.svelte) under PageHead.svelte
  (Back to pages: back to the pages list, browse). The two swap with a slide (lib/slide.js):
  a page or a template opened comes in from the right, the list comes back from the left. A page is a list of sections
  holding widgets (src/render/layout/), and nothing else. A page's panel has four tabs (Tabs.svelte,
  the open one kept per page in ui.sections["pagetab:<file>"]; unknown, or the old Element
  motion: Sections; a saved SEO tab: Settings):
    Sections     SectionsList.svelte: the section cards and the dashed Add section card. One
                 Settings are not in the panel: a section's open in a floating pop-up
                 (SectionPopup.svelte, ui.section; a card's double click or the toolbar's
                 gear), a widget's in another (WidgetPopup.svelte, ui.widget; a widget row's
                 double click or Enter, or the widget clicked in the preview); one at a time.
                 The Add widget modal (WidgetsModal.svelte, openWidgets): the widget added opens
                 The widgets' motion is in the same tree (SectionCard.svelte's motion): each
                 row's animation and Replay, the selected widget's motion in its card, its
                 animated elements under it, then the ones outside the widgets (Fixed
                 elements) after Add section.
    Page motion  PageMotionPanel.svelte: the page's cards, Scroll backdrop (its backdrop)
                 then Page entrance (its curtain). The preview's clicks arrange, as on
                 Sections (no widget list here). The top tab stays Pages.
    Style        PageStylePanel.svelte: the page's own palette (5 slots, each the site's until set)
    Settings     SeoSection.svelte: two cards, SEO (the fields, search result and share
                 card) and Custom code (the page's slots). A saved SEO tab opens this one.
  The Header has three tabs (the open one in ui.sections.headertab; unknown: Menu):
    Menu         HeaderPart.svelte: the nav links (border-only cards)
    Elements     Title, Logo, CTA button and Labels, each a collapsible card
    Style        the header's height in grid rows, desktop and phone (header.json rows, rowsPhone)
  The footer is sections only (no tabs). While this tab is open the preview is a
  layout canvas (overlay.js): a click picks a widget, a drag moves it, its handles resize it and
  a double click edits a text in place (preview-edit.js); links and buttons don't follow; a click on
  empty space or Esc drops the selection. The selected widget's section shows its grid (faint
  cells). Sources in the areas list (AreaList.svelte) opens Sources (SourcesModal.svelte,
  openSources); so does a list item's text clicked in the preview.

  Selection goes both ways through ui.selection: main.js sets it when a text is clicked in
  the preview, a field sets it (via the bridge) when it gets focus. This panel opens the widget
  of that text, highlights its field and scrolls to it.
-->
<script>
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
  } from './ui.svelte.js';
  import HeaderPart from './HeaderPart.svelte';
  import PageHead from './PageHead.svelte';
  import TemplatePanel from './TemplatePanel.svelte';
  import PagesList from './PagesList.svelte';
  import PageMotionPanel from './PageMotionPanel.svelte';
  import PageStylePanel from './PageStylePanel.svelte';
  import Tabs from './Tabs.svelte';
  import WidgetPopup from './WidgetPopup.svelte';
  import { createPopup } from '../widget-popup.js';
  import SectionPopup from './SectionPopup.svelte';
  import SectionsList from './SectionsList.svelte';
  import SectionToolbar from './SectionToolbar.svelte';
  import { locate } from '../reveal.js';
  import SeoSection from './SeoSection.svelte';
  import { openSources, openWidgets } from './modals.svelte.js';
  import { allFields, contentGroups, groupFor } from './content-groups.js';
  import { splitEdit } from '../../render/helpers.js';
  import { parse } from '../lib/pointer.js';
  import { targetFile } from '../layout-sync.js';
  import { WIDGET_TYPES } from '../../widgets/index.js';
  import { addWidget } from '../layout-ops.js';
  import { shownRows as shownRowsIn } from '../shown-rows.js';
  import { swapView } from '../lib/slide.js';
  import Hint from './Hint.svelte';

  // live: reactive store (live.svelte.js); bridge: the preview (../preview-runtime.js);
  // actions: main.js
  let { live, bridge, actions } = $props();

  let view = $state();

  // The texts come from the preview's [data-edit] elements: re-read them after every edit
  // (widgets may have moved) and when the preview shows another page.
  const groups = $derived.by(() => {
    ui.previewVersion;
    return live.read((store) => contentGroups(store, bridge, ui.target));
  });
  const waiting = $derived.by(() => {
    ui.previewVersion;
    return ui.target.id !== 'header' && !bridge.doc;
  });
  // the file whose sections are listed: the page's (the one picked at once, before the preview
  // gets there: layout-sync.js targetFile), or the footer's
  const file = $derived.by(() => {
    ui.previewVersion;
    return targetFile(ui.target, bridge.doc);
  });
  const sections = $derived.by(() => {
    const list = file && live.current(file)?.sections;
    return Array.isArray(list) ? list : [];
  });
  // the widget whose settings are in the pop-up (one only; gone, e.g. undone: none)
  const popG = $derived(
    (file && ui.popup && groups.find((g) => g.widget && g.id === ui.widget)) || null,
  );
  const popup = createPopup();
  // the section whose settings are in the pop-up: only the selected one (deselected: none), and
  // not one that is gone (e.g. deleted or undone)
  const popSection = $derived(
    !ui.widget &&
      ui.section &&
      ui.section === ui.selSection &&
      sections.some((s) => s?.id === ui.section)
      ? ui.section
      : null,
  );
  $effect(() => {
    // its section deleted or deselected: the pop-up closes for good (not back when undone)
    if (ui.section && !popSection && !ui.widget && file) untrack(closeSectionPopup);
  });
  // the files in content/en/sources/, for a list item's source
  const sourceIds = $derived(live.sources);

  // a page's tabs, the open one per page file
  const TABS = [
    ['sections', 'Sections'],
    ['page-motion', 'Page motion'],
    ['style', 'Style'],
    ['page-settings', 'Settings'],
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
  // ui.pageTab is the open page's tab (kept per page), null for the pages list or a site part;
  // Page motion stays open from page to page (and after a refresh); the pages list or a site
  // part ends it.
  const MOTION_TABS = ['page-motion'];
  $effect(() => {
    const listing = ui.mode === 'browse' || ui.target.kind !== 'page';
    const f = file;
    const kept = tab;
    untrack(() => {
      if (listing) {
        if (ui.pageTab !== null) actions.setPageTab(null);
      } else if (f && MOTION_TABS.includes(ui.pageTab) && !MOTION_TABS.includes(kept)) {
        ui.sections[`pagetab:${f}`] = ui.pageTab;
      } else if (f && ui.pageTab !== kept) actions.setPageTab(kept); // f: the page is known
    });
  });
  const tabsId = $props.id();

  const onsource = (file, index, edit) => openSources({ file, index, edit });
  const itemOf = (f) => Number(parse(f.ptr)[0]) || 0; // a source field's item

  /** Open animation `name` in the library (Animations > Motion). */
  function openLibrary(name = '') {
    ui.library = { name };
    actions.setPanel('animations');
  }

  function openWidget(id) {
    selectWidgets([id]);
    openPopup();
  }
  // the toolbar's gear: scrolled to in the preview, opened (as a card's double click); again: closed
  function enterSection(id) {
    if (ui.section === id) return void closeSectionPopup();
    locate(bridge, id);
    openSectionPopup(id);
  }
  // a click on the list's empty space (no card, no control): no section selected
  const CONTROLS = 'a, button, input, select, textarea, label, [contenteditable], [role="menu"]';
  function deselect(e) {
    if (!ui.selSection || e.target.closest?.(`.card, ${CONTROLS}`)) return;
    deselectSections();
  }

  // Add widget (a section card's): every type on offer; the widget added opens
  const types = $derived(
    Object.values(WIDGET_TYPES).map(({ type, label, icon, line, sketch }) => ({
      value: type,
      label,
      icon,
      line,
      sketch,
    })),
  );
  // where the section's widgets are in the preview now (rows.js's --fr / --frs: an auto
  // widget's real height, a follower's row), so the new one goes below all of them
  const shownRows = (at) =>
    shownRowsIn(
      bridge?.doc,
      (live.store.current[file]?.sections?.[at]?.widgets || []).map((widget) => widget.id),
    );
  // first the preview catches up with the last edits (typed text, a size: their renders and
  // rows), so the new widget goes below what they make, not a stale height
  // (an edit on its way: a Ctrl+S meanwhile waits for it, F103)
  const addTo = (at, type) =>
    editComing(async () => {
      await hooks.settled();
      selectWidgets([addWidget(live.store, file, at, type, { shown: shownRows(at) }).id]);
      autoPopup();
      // the picker's search must not keep the keys: Enter starts Edit text (G17)
      bridge?.doc?.defaultView?.focus();
    });

  /** Open the widget holding `edit` and scroll to it (a Header label: its field); list items open the Sources modal. */
  async function reveal(edit) {
    await tick(); // not inside the effect below: the modal renders synchronously when opened
    const group = groups.find((g) => allFields(g).some((f) => f.edit === edit));
    if (!group) {
      // a template widget's bound text: open that widget's pop-up, not the Sources modal
      if (ui.target?.kind === 'item-template') {
        if (ui.widget) autoPopup();
        return;
      }
      const { file, ptr } = splitEdit(edit);
      // A list item shown on the home page (a person's name): edit it in the modal.
      if (groupFor(live.store, { file, ptr })?.id.startsWith('source:'))
        return openSources({ file, index: itemOf({ ptr }), edit });
    } else {
      if (isPage && tab !== 'sections') pickTab('sections');
      // open unless it's the widget whose pop-up is already open (no reopen)
      // (not after the user closed it: then only selected, F14)
      if (!(ui.popup && ui.widget === group.id)) {
        selectWidgets([group.id]);
        autoPopup();
      }
    }
    await tick();
    document
      .querySelector(`.spop [data-edit="${CSS.escape(edit)}"]`)
      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // the pages list and a page or template's view swap with the same slide, clipped to
  // `.ed-view` (lib/slide.js): a page or template opened comes in from the right, Back
  // to pages brings the list from the left; one still copy of the whole view going slides
  // out, one of the view coming slides in
  const browsing = $derived(ui.mode === 'browse');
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
    // a text clicked in the preview: its widget, not the pages list
    untrack(() => setMode('edit'));
    reveal(edit);
  });
  // a widget clicked in the preview: the same
  $effect(() => {
    if (ui.widget) untrack(() => setMode('edit'));
  });
  // Add widget (the section toolbar's, an empty section card's): the widget types, then section `at`
  const pickWidget = (at) => openWidgets({ at, types, onpick: (type, to) => addTo(to, type) });
</script>

<div class="ed-view" bind:this={view}>
  {#if browsing}
    <section class="ed-body">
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
    {#if file && !waiting && shownTab === 'sections'}
      <SectionToolbar {live} {file} {bridge} onsection={enterSection} onadd={pickWidget} />
    {/if}
    <!-- (a click on its empty space deselects the section card: a pointer shortcut, Esc too) -->
    <section
      class="ed-body"
      id="{tabsId}-panel"
      role={isPage || isHeader ? 'tabpanel' : undefined}
      aria-labelledby={isPage
        ? `${tabsId}-${shownTab}`
        : isHeader
          ? `${tabsId}-${headerTab}`
          : undefined}
      onclick={shownTab === 'sections' ? deselect : undefined}
    >
      {#if waiting}
        <Hint>Waiting for the preview…</Hint>
      {:else if file && shownTab === 'sections'}
        <div class="list">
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
        {#if isPage && shownTab === 'page-motion'}
          <PageMotionPanel {live} {actions} {file} />
        {:else if isPage && shownTab === 'style'}
          <PageStylePanel {live} {file} />
        {:else if isPage && shownTab === 'page-settings'}
          <SeoSection {live} {file} {actions} />
        {:else if ui.target.id === 'header'}
          <HeaderPart {live} tab={headerTab} />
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
  // the list ↔ page/template slide is clipped to this box; flex:1 so the body still fills
  .ed-view {
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: clip;
    position: relative;
  }

  // the tabs' line runs the panel's full width, above the scrolling body
  :global(.page-tabs) {
    flex: none;
    padding: 0; // a tab's own 12px: its label on the 12px edge
  }

  // the section cards: the body's height at least
  .list {
    display: flex;
    flex: 1 0 auto;
    flex-direction: column;
    gap: var(--space-2);
    min-width: 0;
  }
</style>
