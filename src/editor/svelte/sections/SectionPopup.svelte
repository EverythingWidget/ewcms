<script>
  import Form from '../fields/Form.svelte';
  import DividerShapePicker from './DividerShapePicker.svelte';
  import { ui, setForm } from '../state/ui.svelte.js';
  import { sectionTabOf } from '../../lib/section-style.js';
  import { sectionFormSchema } from '../../forms/panels.js';
  import { dividerOf } from '../../../render/layout/divider.js';
  import { writeFormField } from '../../forms/write.js';

  let { live, bridge, file, id, popup, onclose } = $props();

  const sections = $derived.by(() => {
    const list = live.current(file)?.sections;
    return Array.isArray(list) ? list : [];
  });
  const at = $derived(sections.findIndex((s) => s?.id === id));
  const title = $derived.by(() => {
    const n = sections[at]?.name;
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
  const divider = $derived(dividerOf(sections[at]));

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
    tabsClass="section-popup__tabs"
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
  :global(.settings-popup--section .settings-popup__body) {
    padding-top: 0;
  }

  :global(.settings-popup--section .settings-popup__body > .group-fields) {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
  }

  :global(.settings-popup--section .settings-popup__body > .group-fields > *) {
    grid-column: 1 / -1;
    min-width: 0;
  }

  :global(.settings-popup--section .settings-popup__body > .group-fields > .is-half) {
    grid-column: auto;
  }

  :global(.settings-popup--section .section-popup__tabs) {
    position: sticky;
    top: 0;
    z-index: 2;
    margin: 0 calc(-1 * var(--space-3)) var(--space-4);
    background: var(--surface);
  }

  :global(.settings-popup--section .section-popup__tabs .tabs__btn) {
    height: var(--size-row);
  }
</style>
