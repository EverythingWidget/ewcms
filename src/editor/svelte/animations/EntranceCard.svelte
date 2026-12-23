<script>
  import Form from '../fields/Form.svelte';
  import Button from '../controls/Button.svelte';
  import Collapsible from '../controls/Collapsible.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { splitEdit } from '../../../render/helpers.js';
  import { curtainMode } from '../../../render/content/transitions.js';
  import Hint from '../controls/Hint.svelte';
  import { entrancePageCurtainFormSchema } from '../../forms/panels.js';
  import { writeFormField } from '../../forms/write.js';

  let { live, onsettings } = $props();

  const route = $derived(live.routeOf(ui.path));
  const page = $derived(route ? splitEdit(route.transitionEdit) : null);
  const text = $derived(route ? splitEdit(route.curtainEdit) : null);
  const stored = $derived.by(() => {
    return text ? live.get(text.file, text.ptr) : undefined;
  });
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
    <Form {schema} {live} transient slots={{ entranceSettings, curtainTextActions }} />
  {/if}
</Collapsible>

{#snippet entranceSettings()}
  <Button variant="link" onclick={onsettings}>Page entrance settings</Button>
{/snippet}

{#snippet curtainTextActions()}
  {#if stored === ''}
    <Button icon="rotate-left" onclick={() => writeFormField(live, { file: text.file, ptr: text.ptr, edit: route.curtainEdit, write: 'page-curtain-text' }, undefined)}>
      Use the title
    </Button>
  {:else}
    <Button
      variant="ghost"
      icon="xmark"
      aria-label="Clear the curtain text"
      title="Clear the curtain text: the curtain shows no text"
      onclick={() =>
        writeFormField(
          live,
          { file: text.file, ptr: text.ptr, edit: route.curtainEdit, write: 'page-curtain-text' },
          '',
        )}
    />
  {/if}
{/snippet}
