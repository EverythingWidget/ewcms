<script>
  import WidgetSource from './WidgetSource.svelte';
  import Form from '../fields/Form.svelte';
  import { listLeadFormSchema } from '../../forms/panels.js';
  import TemplateActions from '../templates/TemplateActions.svelte';
  import { PRESETS, templatePickerGroups } from '../../../widgets/list/presets.js';

  let { g, live, base, list = false, shown, sourceIds, onsource } = $props();

  const templatePtr = $derived(`${base}/config/template`);
  const templateId = $derived.by(() => {
    return live.get(g.file, templatePtr) || PRESETS[0].id;
  });
  const templateOptions = $derived.by(() => {
    const own = Object.entries(live.content?.templates || {})
      .map(([id, tpl]) => ({ value: id, label: tpl?.name || id }))
      .sort((a, b) => a.label.localeCompare(b.label));
    return templatePickerGroups(own);
  });
  const setTemplate = (id) =>
    live.store.set(g.file, templatePtr, id, {
      key: `config:${g.file}${templatePtr}`,
      source: 'panel',
      structure: true,
    });
  const leadSchema = $derived.by(() => {
    const schema = listLeadFormSchema(g.file, base, templateId, templateOptions, live);
    return {
      ...schema,
      fields: schema.fields.map((f) =>
        f.pointer === '/config/showOnly' ? { ...f, helpContent: showOnlyTip } : f,
      ),
    };
  });
  let note = $state('');
</script>

{#snippet tip()}
  <b>Source</b>: where the List gets its items, one copy of the template each.
  <b>From URL</b>: the items that match the page’s URL (only on a [param] page).
  <b>A source</b>: every item of a list in Sources. <b>None</b>: no items. <b>Order</b>: the
  source’s; drag its items in Sources to change it.
{/snippet}

{#snippet showOnlyTip()}
  <b>Show only</b>: of the source’s items, only those whose property has the
  value you pick (one property, one value). <b>All items</b> shows every item. Changing the items
  in Sources changes what the List shows.
{/snippet}

<div class="list-lead">
  <Form
    schema={leadSchema}
    {live}
    {sourceIds}
    {onsource}
    transient
    context={{ onTemplate: () => (note = '') }}
    slots={{ templateActions, source: sourceSlot }}
  />
</div>

{#snippet templateActions()}
  <div class="list-lead__template" data-template-picker>
    <TemplateActions
      {live}
      file={g.file}
      {templateId}
      {setTemplate}
      source={shown?.source || ''}
      bind:note
    />
  </div>
{/snippet}

{#snippet sourceSlot()}
  <WidgetSource {g} {live} {base} {list} {shown} {sourceIds} {onsource} {tip} />
{/snippet}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .list-lead {
    @include stack(var(--space-3));
    min-width: 0;
  }

  .list-lead__template {
    @include stack(var(--space-2));
    min-width: 0;
  }
</style>
