<script>
  import { tableSize } from '../../../widgets/table/ops.js';

  import { widgetOf } from '../../lib/widget-at.js';

  let { live, f } = $props();

  const size = $derived(tableSize(widgetOf(live, f)?.rows));
</script>

<p class="table-size__count">Rows {size.rows} · {size.cols} columns</p>

<style lang="scss">
  .table-size__count {
    margin: 0;
    color: var(--c-text);
  }
</style>
