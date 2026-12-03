<!--
  A section's settings in the settings pop-up (SettingsPopup.svelte: its place, drag, header,
  Locate, ×, the line to its card). One settings pop-up at a time (opening a widget's closes
  this one and the other way round: ui.section / ui.widget). Opened by a section card's double
  click (SectionsList.svelte) or the toolbar's gear (SectionToolbar.svelte); it goes when its
  section does. Header: the rows icon, the section's name ("Section N" without one). Then two
  tabs, the last one picked kept for every section (ui.sections["sectiontab"],
  ../section-style.js), as a widget's pop-up keeps its own:
    Layout   SectionSettings.svelte: Name, Height, Width, a custom height's Rows
    Style    SectionStyle.svelte: Role colors, Background image, then (with an image) Fit,
             Shade and Place
  Both tabs are laid out in one place, the one not shown hidden: its height is the taller one's,
  so switching moves nothing; the tabs stay put (48px) while the body scrolls.
    live, bridge, file, id (the section's), popup (createPopup()), onclose
-->
<script>
  import SettingsPopup from './SettingsPopup.svelte';
  import SectionSettings from './SectionSettings.svelte';
  import SectionStyle from './SectionStyle.svelte';
  import Tabs from './Tabs.svelte';
  import { ui } from './ui.svelte.js';
  import { SECTION_TABS, SECTION_TAB_KEY, sectionTabOf } from '../section-style.js';

  let { live, bridge, file, id, popup, onclose } = $props();

  // a fresh copy after every edit (SectionSettings reads the values from it), found by its id
  const sections = $derived.by(() => {
    const list = live.current(file)?.sections;
    return Array.isArray(list) ? list : [];
  });
  const at = $derived(sections.findIndex((s) => s?.id === id));
  const title = $derived.by(() => {
    const n = sections[at]?.name;
    return (typeof n === 'string' && n.trim()) || `Section ${at + 1}`;
  });

  // Layout | Style: the last one picked, for every section
  const tab = $derived(sectionTabOf(ui.sections));
  const pickTab = (v) => (ui.sections[SECTION_TAB_KEY] = v);
  const uid = $props.id();

  const card = () => document.querySelector(`.card[data-section="${CSS.escape(id)}"]`);
</script>

{#if at >= 0}
  <SettingsPopup
    tone="section"
    {id}
    {title}
    icon="grip-lines"
    iconTitle="Section"
    {bridge}
    {popup}
    {onclose}
    {card}
  >
    <Tabs
      class="sec-tabs"
      label="Section"
      tabs={SECTION_TABS}
      value={tab}
      onpick={pickTab}
      id={uid}
      panel="{uid}-panel"
    />
    <div class="sec-panes" id="{uid}-panel" role="tabpanel" aria-labelledby="{uid}-{tab}">
      <div class={['sec-pane', tab !== 'layout' && 'is-hidden']} inert={tab !== 'layout'}>
        <SectionSettings {live} {bridge} {file} {at} {sections} />
      </div>
      <div class={['sec-pane', tab !== 'style' && 'is-hidden']} inert={tab !== 'style'}>
        <SectionStyle {live} {file} {at} {sections} />
      </div>
    </div>
  </SettingsPopup>
{/if}

<style lang="scss">
  // the tabs' line edge to edge, staying put while the body scrolls (as the widget pop-up's)
  :global(.spop--section .spop__body) {
    padding-top: 0;
  }

  :global(.spop--section .sec-tabs) {
    position: sticky;
    top: 0;
    z-index: 2;
    margin: 0 calc(-1 * var(--space-3)) var(--space-4);
    background: var(--surface);
  }

  :global(.spop--section .sec-tabs .tabs__btn) {
    height: 48px;
  }

  // both tabs in one cell: the taller one sets the height, the other hidden (no shift on a switch)
  .sec-panes {
    display: grid;
  }

  .sec-pane {
    grid-area: 1 / 1;
    min-width: 0;
  }

  // hidden, it and everything in it (a child that sets visibility: visible, an unsaved dot or a
  // reset arrow, would otherwise show through over the tab in view); its size stays
  .sec-pane.is-hidden,
  .sec-pane.is-hidden :global(*) {
    visibility: hidden !important;
  }
</style>
