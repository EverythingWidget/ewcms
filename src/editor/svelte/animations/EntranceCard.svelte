<script>
  import Form from '../fields/Form.svelte';
  import Collapsible from '../controls/Collapsible.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { splitEdit } from '../../../render/helpers.js';
  import { curtainMode } from '../../../render/content/transitions.js';
  import Hint from '../controls/Hint.svelte';
  import { entrancePageCurtainFormSchema } from '../../forms/panels.js';

  let { live, onsettings } = $props();

  const route = $derived(live.routeOf(ui.path));
  const page = $derived(route ? splitEdit(route.transitionEdit) : null);
  const text = $derived(route ? splitEdit(route.curtainEdit) : null);
  const curtain = $derived.by(() => {
    const at = route && splitEdit(route.transitionEdit);
    return at ? curtainMode(live.get(at.file, at.ptr)) : 'global';
  });
  const schema = $derived(
    page && text ? entrancePageCurtainFormSchema(live, route, page, text) : null,
  );
</script>

<Collapsible
  key="motion:entrance"
  title="Page entrance"
  name={curtain === 'off' ? 'Off (page fade)' : 'Site default'}
>
  <Hint>How visitors arrive at this page.</Hint>
  {#if schema}
    <Form
      {schema}
      {live}
      transient
      context={{ onsettings, text, curtainEdit: route.curtainEdit }}
    />
  {/if}
</Collapsible>
