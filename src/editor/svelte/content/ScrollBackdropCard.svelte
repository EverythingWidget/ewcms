<script>
  import ScrollBackdrop from './ScrollBackdrop.svelte';
  import Collapsible from '../controls/Collapsible.svelte';
  import { isObject } from '../../../render/is.js';
  import Hint from '../controls/Hint.svelte';

  let { live, file } = $props();

  const backdrop = $derived.by(() => {
    const b = live.get(file, '/backdrop');
    if (!isObject(b)) return 'Off';
    const has = Array.isArray(b.images) && b.images.some(Boolean);
    return has && b.enabled !== false ? 'On' : 'Off';
  });
</script>

<Collapsible key="page:backdrop" id="scroll-backdrop" title="Scroll backdrop" name={backdrop}>
  <Hint>The images behind the page’s sections that change as the visitor scrolls.</Hint>
  <ScrollBackdrop {live} {file} />
</Collapsible>
