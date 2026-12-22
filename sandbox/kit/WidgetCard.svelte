<!--
  One widget's card in a section card's list: the real WidgetCard.svelte (its type, its title
  under it, eye, Duplicate, Delete; no order). Put it in a <ul> (SectionCard does).
    widget   { id, type, title?, config? }   config.enabled === false: hidden (faint, eye-slash)
-->
<script>
  import WidgetCard from '../../src/editor/svelte/widgets/WidgetCard.svelte';

  let { widget } = $props();
</script>

<WidgetCard
  {widget}
  onopen={() => {}}
  onshow={() => {}}
  onduplicate={() => {}}
  ondelete={() => {}}
/>
