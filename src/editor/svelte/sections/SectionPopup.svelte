<script>
  import Form from '../fields/Form.svelte';
  import DividerShapePicker from './DividerShapePicker.svelte';
  import { ui, setForm } from '../state/ui.svelte.js';
  import { sectionTabOf } from '../../lib/section-style.js';
  import { sectionFormSchema } from '../../forms/panels.js';
  import { dividerOf } from '../../../render/layout/divider.js';
  import { shownSection } from '../../lib/item-section.js';
  import { writeFormField } from '../../forms/write.js';

  let { live, bridge, file, id, popup, onclose } = $props();

  const sections = $derived.by(() => {
    const list = live.current(file)?.sections;
    return Array.isArray(list) ? list : [];
  });
  const at = $derived(sections.findIndex((s) => s?.id === id));
  const title = $derived.by(() => {
    live.current(file);
    const n = shownSection(live.store, file, at)?.name;
    return (typeof n === 'string' && n.trim()) || `Section ${at + 1}`;
  });

  const tab = $derived(sectionTabOf(ui.form));
  const pickTab = (v) => setForm(id + '/' + v);
  const schema = $derived(
    sectionFormSchema(live, {
      file,
      at,
      id,
      title,
      phone: ui.viewport === 'phone',
      secRows: ui.secRows,
    }),
  );
  const divider = $derived.by(() => {
    live.current(file);
    return dividerOf(shownSection(live.store, file, at));
  });

  const card = () => document.querySelector(`.card[data-section="${CSS.escape(id)}"]`);
</script>

{#if at >= 0}
  <Form
    {schema}
    {live}
    {bridge}
    {tab}
    ontab={pickTab}
    tone="section"
    icon="grip-lines"
    iconTitle="Section"
    {popup}
    {onclose}
    {card}
    context={{ at, file }}
    slots={divider ? { dividerShape } : {}}
  />
{/if}

{#snippet dividerShape()}
  <DividerShapePicker
    labelledby="divider-shape"
    value={divider.shape}
    onpick={(shape) =>
      writeFormField(
        live,
        {
          file,
          ptr: `/sections/${at}/divider/shape`,
          pointer: '/divider/shape',
          type: 'divider-shape',
          write: 'divider',
        },
        shape,
        { at, file },
      )}
  />
{/snippet}

<style lang="scss">
  :global(.settings-popup--section :is(.settings-popup__body, .settings-popup__panel) > .group-fields) {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
  }

  :global(.settings-popup--section :is(.settings-popup__body, .settings-popup__panel) > .group-fields > *) {
    grid-column: 1 / -1;
    min-width: 0;
  }

  :global(.settings-popup--section :is(.settings-popup__body, .settings-popup__panel) > .group-fields > .is-half) {
    grid-column: auto;
  }
</style>
