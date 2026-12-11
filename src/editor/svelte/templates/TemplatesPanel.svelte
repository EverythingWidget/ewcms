<script>
  import PagesList from '../content/PagesList.svelte';

  let { live, actions } = $props();
</script>

<section class="app__body" aria-label="Templates">
  <PagesList {live} {actions} area="templates" />
</section>
