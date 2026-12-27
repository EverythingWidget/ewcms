<script>
  import Button from '../controls/Button.svelte';
  import { addCol, addRow, tableSize } from '../../../widgets/table/ops.js';

  let { live, file, base, widget } = $props();

  const size = $derived(tableSize(widget?.rows));
  const write = (rows) =>
    live.store.set(file, `${base}/rows`, rows, { source: 'panel', structure: true });
</script>

<div class="table-settings">
  <p class="table-settings__count">Rows {size.rows} · {size.cols} columns</p>
  <div class="table-settings__adds">
    <Button variant="ghost" onclick={() => write(addRow(widget?.rows))}>+ Add row</Button>
    <Button variant="ghost" onclick={() => write(addCol(widget?.rows))}>+ Add column</Button>
  </div>
</div>

<style lang="scss">
  .table-settings {
    display: grid;
    gap: var(--space-2);
  }

  .table-settings__count {
    margin: 0;
    color: var(--c-text);
  }

  .table-settings__adds {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }
</style>
