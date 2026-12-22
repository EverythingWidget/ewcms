<script>
  import WidgetInspector from './WidgetInspector.svelte';

  let { g, live, bridge, sourceIds, onsource, popup, onclose } = $props();

  const card = () => document.querySelector(`.widget-card[data-widget-card="${CSS.escape(g.id)}"]`);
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
  {card}
  focus={() => card()?.querySelector('.widget-card__open')}
/>

