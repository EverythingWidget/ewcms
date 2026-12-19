<script>
  import Form from '../fields/Form.svelte';
  import SectionSettings from './SectionSettings.svelte';
  import SectionStyle from './SectionStyle.svelte';
  import SectionDivider from './SectionDivider.svelte';
  import { ui, setForm } from '../state/ui.svelte.js';
  import { SECTION_TABS, sectionTabOf } from '../../lib/section-style.js';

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

  const tab = $derived(sectionTabOf(ui.form));
  const pickTab = (v) => setForm(id + '/' + v);
  const schema = $derived({
    id,
    title,
    save: file,
    surface: 'popup',
    element: id,
    tabs: SECTION_TABS.map(([t, label]) => ({ id: t, label, fields: [] })),
  });

  const card = () => document.querySelector(`.card[data-section="${CSS.escape(id)}"]`);
</script>

{#if at >= 0}
  <Form
    {schema}
    {live}
    {bridge}
    {tab}
    ontab={pickTab}
    tone="section"
    icon="grip-lines"
    iconTitle="Section"
    {popup}
    {onclose}
    {card}
    tabsClass="section-popup__tabs"
    customTabs={['layout', 'style', 'divider']}
  >
    {#snippet children(open)}
      {#if open === 'style'}
        <SectionStyle {live} {file} {at} {sections} />
      {:else if open === 'divider'}
        <SectionDivider {live} {file} {at} {sections} />
      {:else}
        <SectionSettings {live} {bridge} {file} {at} {sections} />
      {/if}
    {/snippet}
  </Form>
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
</style>
