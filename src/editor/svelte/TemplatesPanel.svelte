<script>
  import PagesList from './PagesList.svelte';

  let { live, actions } = $props();
</script>

<section class="ed-body" aria-label="Templates">
  <PagesList {live} {actions} area="templates" />
</section>
