<script>
  import { tableSize } from '../../../widgets/table/ops.js';

  let { context = {} } = $props();

  const size = $derived(tableSize(context.widget?.rows));
</script>

<p class="table-size__count">Rows {size.rows} · {size.cols} columns</p>

<style lang="scss">
  .table-size__count {
    margin: 0;
    color: var(--c-text);
  }
</style>
