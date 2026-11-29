<!--
  A section's settings in the settings pop-up (SettingsPopup.svelte: its place, drag, header,
  Locate, ×, the line to its card). One settings pop-up at a time (opening a widget's closes
  this one and the other way round: ui.section / ui.widget). Opened by a section card's double
  click (SectionsList.svelte) or the toolbar's gear (SectionToolbar.svelte); it goes when its
  section does. Header: the rows icon, the section's name ("Section N" without one). Then its
  fields (SectionSettings.svelte: Name, Height, Width, a custom height's Rows), no tabs.
    live, bridge, file, id (the section's), popup (createPopup()), onclose
-->
<script>
  import SettingsPopup from './SettingsPopup.svelte';
  import SectionSettings from './SectionSettings.svelte';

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

  const card = () => document.querySelector(`.collapsible[data-section="${CSS.escape(id)}"]`);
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
    <SectionSettings {live} {bridge} {file} {at} {sections} />
  </SettingsPopup>
{/if}
