<script>
  import EntrancePageCurtain from './EntrancePageCurtain.svelte';
  import Collapsible from '../controls/Collapsible.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { splitEdit } from '../../../render/helpers.js';
  import { curtainMode } from '../../../client/anim/curtain.js';
  import Hint from '../controls/Hint.svelte';

  let { live, onsettings } = $props();

  const route = $derived(live.routeOf(ui.path));
  const curtain = $derived.by(() => {
    const at = route && splitEdit(route.transitionEdit);
    return at ? curtainMode(live.get(at.file, at.ptr)) : 'global';
  });
</script>

<Collapsible
  key="motion:entrance"
  title="Page entrance"
  name={curtain === 'off' ? 'Off (page fade)' : 'Site default'}
>
  <Hint>How visitors arrive at this page.</Hint>
  <EntrancePageCurtain {live} {onsettings} />
</Collapsible>
