<script>
  import Button from '../controls/Button.svelte';
  import { linkWidget } from '../../overlay/layout-ops.js';
  import { linkOf } from '../../../render/layout/index.js';
  import { ui } from '../state/ui.svelte.js';
  import { shownRows as shownRowsIn } from '../../overlay/shown-rows.js';
  import { widgetAt, widgetOf } from '../../lib/widget-at.js';

  let { live, f, bridge = null } = $props();

  const phoneView = $derived(ui.viewport === 'phone');
  const loc = $derived(widgetAt(live, f));
  const widget = $derived(widgetOf(live, f));
  const link = $derived(linkOf(widget, phoneView));
  const shownStart = () => shownRowsIn(bridge?.doc, [loc?.id])[loc?.id]?.row;
  const detach = () =>
    loc &&
    linkWidget(live.store, loc.file, loc.at, loc.j, null, 0, {
      phone: phoneView,
      row: shownStart(),
    });
</script>

{#if link}
  <Button variant="ghost" onclick={detach}>Detach</Button>
{/if}
