<script>
  import Form from '../fields/Form.svelte';
  import { templateWidgetFormSchema } from '../../forms/panels.js';
  import TemplateActions from './TemplateActions.svelte';
  import { sourceIds as sourceIdsOf } from '../../../render/content/files.js';
  import { sampleSource } from '../../../widgets/list/template-preview.js';
  import { schemaOf } from '../../../render/content/schemas.js';
  import { ITEM_WIDGETS, itemSection } from '../../../widgets/list/item-grid.js';
  import { widgetType } from '../../../widgets/index.js';
  import { MIN_TEXT_PX, sizeLine, textSizes } from '../../lib/small-text.js';
  import Hint from '../controls/Hint.svelte';

  let { live, bridge = null, file, j } = $props();

  let sizes = $state({});
  $effect(() => {
    const read = () => {
      const next = textSizes(bridge?.doc);
      if (JSON.stringify(next) !== JSON.stringify(sizes)) sizes = next;
    };
    read();
    const t = setInterval(read, 700);
    return () => clearInterval(t);
  });

  const tpl = $derived.by(() => {
    return live.current(file) || null;
  });
  const section = $derived(itemSection(tpl));
  const widgets = $derived(Array.isArray(section?.widgets) ? section.widgets : []);
  const w = $derived(widgets[j] || {});
  const b = $derived(`${ITEM_WIDGETS}/${j}`);
  const from = $derived(sampleSource(live.content, tpl));
  const schema = $derived(from ? schemaOf(live.content, from) : null);
  const listProps = $derived(
    (schema?.properties || [])
      .filter(
        (p) =>
          p.type === 'images' || (from && Array.isArray(live.content.sources[from]?.[0]?.[p.key])),
      )
      .map((p) => [p.key, p.label || p.key]),
  );
  const sourceIds = $derived(sourceIdsOf(live.store.current));
  const roleSchema = $derived(
    templateWidgetFormSchema(file, b, w, {
      join: !!widgetType(w.type)?.inTemplate?.join && w.join !== undefined,
      live,
    }),
  );
  let note = $state('');
  const templateId = $derived(w.config?.template || (w.type === 'list' ? 'preset:card' : ''));
</script>

<div class="template-widget-fields">
  <Hint
    flush
    class={[
      'template-widget-fields__size',
      sizes[w.id] < MIN_TEXT_PX && 'template-widget-fields__size--warn',
    ]}
    data-text-size={w.id}
  >
    {sizeLine(sizes[w.id]) || 'No text in the preview'}
  </Hint>
  <Form
    schema={roleSchema}
    {live}
    transient
    context={{
      listProperty: listProps[0]?.[0] || 'images',
      innerFrom: from || sourceIds[0] || '',
      onTemplate: () => (note = ''),
    }}
    slots={{ templateActions }}
  />
</div>

{#snippet templateActions()}
  <div class="template-widget-fields__template" data-template-picker>
    <TemplateActions
      {live}
      {file}
      {templateId}
      setTemplate={(next) =>
        live.store.set(file, `${b}/config/template`, next, { source: 'panel', structure: true })}
      source={from || ''}
      withFile="template"
      bind:note
    />
  </div>
{/snippet}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .template-widget-fields {
    @include stack(var(--space-3));
    align-content: start;
  }

  :global(.template-widget-fields__size) {
    overflow: hidden;
    height: 16px;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  :global(.template-widget-fields__size--warn) {
    color: var(--c-warning);
  }

  .template-widget-fields__template {
    @include stack(var(--space-2));
    min-width: 0;
  }
</style>
