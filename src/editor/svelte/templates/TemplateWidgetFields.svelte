<script>
  import Form from '../fields/Form.svelte';
  import { templateWidgetFormSchema } from '../../forms/panels.js';
  import { sourceIds as sourceIdsOf } from '../../../render/content/files.js';
  import { sampleSource } from '../../../widgets/list/template-preview.js';
  import { schemaOf } from '../../../render/content/schemas.js';
  import { ITEM_WIDGETS, itemSection } from '../../../widgets/list/item-grid.js';
  import { widgetType } from '../../../widgets/index.js';
  import { MIN_TEXT_PX, sizeLine, textSizes } from '../../lib/small-text.js';
  import Hint from '../controls/Hint.svelte';
  import { ui } from '../state/ui.svelte.js';

  let { live, bridge = null, file, j } = $props();

  const sizes = $derived.by(() => {
    ui.previewVersion;
    return textSizes(bridge?.doc);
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
    clip
    class={[
      'template-widget-fields__size',
      sizes[w.id] < MIN_TEXT_PX && 'template-widget-fields__size--warn',
    ]}
    --hint-color={sizes[w.id] < MIN_TEXT_PX ? 'var(--c-warning)' : undefined}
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
      file,
      templateId,
      setTemplate: (next) =>
        live.store.set(file, `${b}/config/template`, next, { source: 'panel', structure: true }),
      source: from || '',
      withFile: 'template',
      note,
      setNote: (v) => (note = v),
    }}
  />
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .template-widget-fields {
    @include stack(var(--space-3));
    align-content: start;
  }
</style>
