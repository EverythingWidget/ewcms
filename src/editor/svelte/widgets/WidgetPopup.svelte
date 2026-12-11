<script>
  import SettingsPopup from '../controls/SettingsPopup.svelte';
  import WidgetInspector from './WidgetInspector.svelte';

  let { g, live, bridge, sourceIds, onsource, popup, onclose } = $props();

  const row = () => document.querySelector(`.widget-row__card[data-widget-row="${CSS.escape(g.id)}"]`);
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
  focus={() => row()?.querySelector('.widget-row__open')}
>
  <WidgetInspector bare {g} {live} {bridge} {sourceIds} {onsource} onback={onclose} />
</SettingsPopup>

<style lang="scss">
  :global(.settings-popup--widget .widget-inspector__tabs) {
    position: sticky;
    top: 0;
    z-index: 2;
    background: var(--surface);
  }

  :global(.settings-popup--widget .tabs__btn) {
    height: var(--size-row);
  }
</style>
