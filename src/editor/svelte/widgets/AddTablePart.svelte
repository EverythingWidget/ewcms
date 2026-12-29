<script>
  import Button from '../controls/Button.svelte';
  import { addCol, addRow } from '../../../widgets/table/ops.js';
  import { widgetBase, widgetOf } from '../../lib/widget-at.js';

  let { live, f, half = false } = $props();

  const rows = $derived(widgetOf(live, f)?.rows);
  const write = (next) =>
    live.store.set(f.file, `${widgetBase(f)}/rows`, next, { source: 'panel', structure: true });
  const column = $derived(f.action === 'add-table-column');
</script>

<div class:is-half={half}>
  <Button variant="ghost" onclick={() => write(column ? addCol(rows) : addRow(rows))}
    >{column ? '+ Add column' : '+ Add row'}</Button
  >
</div>
