<script>
  import SectionProperty from '../sources/SectionProperty.svelte';

  let { f, live } = $props();
</script>

<SectionProperty {live} {f} />
