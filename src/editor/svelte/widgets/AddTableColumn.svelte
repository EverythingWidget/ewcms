<script>
  import Button from '../controls/Button.svelte';
  import { addCol } from '../../../widgets/table/ops.js';

  let { live, context = {}, half = false } = $props();

  const write = (rows) =>
    live.store.set(context.file, `${context.base}/rows`, rows, { source: 'panel', structure: true });
</script>

<div class:is-half={half}>
  <Button variant="ghost" onclick={() => write(addCol(context.widget?.rows))}>+ Add column</Button>
</div>
