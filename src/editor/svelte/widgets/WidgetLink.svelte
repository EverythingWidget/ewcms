<script>
  import WidgetLayout from './WidgetLayout.svelte';

  let { live, bridge = null, context = {} } = $props();
</script>

<WidgetLayout
  {live}
  {bridge}
  file={context.file}
  at={context.at}
  j={context.j}
  id={context.id}
  widget={context.widget}
  part="link"
/>
