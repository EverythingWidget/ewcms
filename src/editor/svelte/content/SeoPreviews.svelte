<script>
  import SeoSection from './SeoSection.svelte';

  let { live, context = {} } = $props();
</script>

<SeoSection {live} file={context.file} actions={context.actions} part="previews" />
