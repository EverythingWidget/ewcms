<!--
  A widget's settings in the settings pop-up (SettingsPopup.svelte: its place, drag, header,
  Locate, ×, the line to its row). Opened by a widget row's double click or Enter
  (WidgetRow.svelte), or a widget clicked in the preview; the panel keeps the list of sections.
  Header: the type's icon, the widget's name once (the accent). Then the widget's tabs and
  fields (WidgetInspector.svelte, bare: no Back, no card, no title line); the tabs stay put
  (48px) while the body scrolls; card buttons use Button.svelte's filled look.
    g, live, bridge, sourceIds, onsource   as WidgetInspector's
    popup     createPopup() (its place)
    onclose   () => close it (closeWidgetPopup)
-->
<script>
  import SettingsPopup from './SettingsPopup.svelte';
  import WidgetInspector from './WidgetInspector.svelte';

  let { g, live, bridge, sourceIds, onsource, popup, onclose } = $props();

  const row = () => document.querySelector(`.brow[data-widget-row="${CSS.escape(g.id)}"]`);
</script>

<SettingsPopup
  tone="widget"
  id={g.id}
  title={g.name || g.title}
  label={g.title}
  icon={g.icon}
  iconTitle={g.title}
  {bridge}
  {popup}
  {onclose}
  card={row}
  focus={() => row()?.querySelector('.brow__open')}
>
  <WidgetInspector bare {g} {live} {bridge} {sourceIds} {onsource} onback={onclose} />
</SettingsPopup>

<style lang="scss">
  // inside the pop-up: the tabs stay put (48px) while the body scrolls
  :global(.spop--widget .card__tabs) {
    position: sticky;
    top: 0;
    z-index: 2;
    background: var(--surface);
  }

  :global(.spop--widget .tabs__btn) {
    height: 48px;
  }
</style>
