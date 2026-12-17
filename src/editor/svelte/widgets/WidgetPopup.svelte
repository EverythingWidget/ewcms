<script>
  import WidgetInspector from './WidgetInspector.svelte';

  let { g, live, bridge, sourceIds, onsource, popup, onclose } = $props();

  const row = () => document.querySelector(`.widget-row__card[data-widget-row="${CSS.escape(g.id)}"]`);
</script>

<WidgetInspector
  bare
  {g}
  {live}
  {bridge}
  {sourceIds}
  {onsource}
  {popup}
  onback={onclose}
  card={row}
  focus={() => row()?.querySelector('.widget-row__open')}
/>

<style lang="scss">
  :global(.settings-popup--widget .widget-inspector__tabs) {
    position: sticky;
    top: 0;
    z-index: 2;
    margin-bottom: var(--space-4);
    background: var(--surface);
  }

  :global(.settings-popup--widget .settings-popup__body > :not(.widget-inspector__tabs)) {
    padding-inline: var(--space-3);
  }

  :global(.settings-popup--widget .tabs__btn) {
    height: var(--size-row);
  }
</style>
