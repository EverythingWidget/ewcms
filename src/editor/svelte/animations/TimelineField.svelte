<script>
  import EntranceCurtainTimeline from './EntranceCurtainTimeline.svelte';

  let { context = {} } = $props();
</script>

<EntranceCurtainTimeline plan={context.plan} edit={context.edit} />
