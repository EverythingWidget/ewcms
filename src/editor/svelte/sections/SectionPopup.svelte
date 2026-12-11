<script>
  import SettingsPopup from '../controls/SettingsPopup.svelte';
  import SectionSettings from './SectionSettings.svelte';
  import SectionStyle from './SectionStyle.svelte';
  import Tabs from '../controls/Tabs.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { SECTION_TABS, SECTION_TAB_KEY, sectionTabOf } from '../../section-style.js';

  let { live, bridge, file, id, popup, onclose } = $props();

  const sections = $derived.by(() => {
    const list = live.current(file)?.sections;
    return Array.isArray(list) ? list : [];
  });
  const at = $derived(sections.findIndex((s) => s?.id === id));
  const title = $derived.by(() => {
    const n = sections[at]?.name;
    return (typeof n === 'string' && n.trim()) || `Section ${at + 1}`;
  });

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
      class="section-popup__tabs"
      label="Section"
      tabs={SECTION_TABS}
      value={tab}
      onpick={pickTab}
      id={uid}
      panel="{uid}-panel"
    />
    <div class="section-popup__panes" id="{uid}-panel" role="tabpanel" aria-labelledby="{uid}-{tab}">
      <div class={['section-popup__pane', tab !== 'layout' && 'is-hidden']} inert={tab !== 'layout'}>
        <SectionSettings {live} {bridge} {file} {at} {sections} />
      </div>
      <div class={['section-popup__pane', tab !== 'style' && 'is-hidden']} inert={tab !== 'style'}>
        <SectionStyle {live} {file} {at} {sections} />
      </div>
    </div>
  </SettingsPopup>
{/if}

<style lang="scss">
  :global(.settings-popup--section .settings-popup__body) {
    padding-top: 0;
  }

  :global(.settings-popup--section .section-popup__tabs) {
    position: sticky;
    top: 0;
    z-index: 2;
    margin: 0 calc(-1 * var(--space-3)) var(--space-4);
    background: var(--surface);
  }

  :global(.settings-popup--section .section-popup__tabs .tabs__btn) {
    height: var(--size-row);
  }

  .section-popup__panes {
    display: grid;
  }

  .section-popup__pane {
    grid-area: 1 / 1;
    min-width: 0;
  }

  // visibility hidden: a child that sets visibility: visible would show through over the tab in view
  .section-popup__pane.is-hidden,
  .section-popup__pane.is-hidden :global(*) {
    visibility: hidden !important;
  }
</style>
