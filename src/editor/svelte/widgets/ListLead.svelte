<script>
  import WidgetSource from './WidgetSource.svelte';
  import Field from '../fields/Field.svelte';
  import { sourceFile } from '../../../render/content/files.js';
  import TemplateActions from '../templates/TemplateActions.svelte';
  import { PRESETS, templatePickerGroups } from '../../../widgets/list/presets.js';
  import Select from '../controls/Select.svelte';
  import { sourceOf, widgetFromOf } from '../../../render/layout/source.js';
  import { showOnlyFields, showOnlyItems, showOnlyValues } from '../../../widgets/list/show-only.js';

  let { g, live, base, list = false, shown, sourceIds, onsource } = $props();

  const itemsOf = (id) => {
    const list = live.get(sourceFile(id), '/items');
    return Array.isArray(list) ? list : [];
  };
  const showOnlyPtr = $derived(`${base}/config/showOnly`);
  const listSource = $derived.by(() => {
    const v = live.get(g.file, `${base}/source`);
    return sourceOf({ source: v }) ? v : null;
  });
  const showOnlyOn = $derived(!!listSource && listSource.mode !== 'item');
  const showOnly = $derived.by(() => {
    const v = live.get(g.file, showOnlyPtr);
    return { property: typeof v?.property === 'string' ? v.property : '', value: v?.value ?? '' };
  });
  const listFrom = $derived(widgetFromOf(live.content, g.file, { source: listSource }));
  const soSchema = $derived.by(() => {
    return listFrom ? live.schema(sourceFile(listFrom)) : null;
  });
  const soItems = $derived(listFrom ? itemsOf(listFrom) : []);
  const soFields = $derived(showOnlyFields(soSchema, soItems));
  const soValues = $derived(
    showOnly.property ? showOnlyValues(soSchema, soItems, showOnly.property) : [],
  );
  const count = (property, value) => showOnlyItems(soItems, { property, value }).length;
  const setShowOnly = (next) =>
    live.store.set(g.file, showOnlyPtr, next, {
      key: `config:${g.file}${showOnlyPtr}`,
      source: 'panel',
      structure: true,
    });
  const pickShowOnlyProperty = (property) => setShowOnly(property ? { property } : undefined);
  const pickShowOnlyValue = (value) =>
    showOnly.property && setShowOnly({ property: showOnly.property, value: String(value) });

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
  let note = $state('');

</script>

{#snippet tip()}
  <b>Source</b>: where the List gets its items, one copy of the template each.
  <b>From URL</b>: the items that match the page’s URL (only on a [param] page).
  <b>A source</b>: every item of a list in Sources. <b>None</b>: no items. <b>Order</b>: the
  source’s; drag its items in Sources to change it.
{/snippet}

<div class="list-lead">
  <div class="list-lead__template" data-template-picker>
    <Field
      edit={`${g.file}#${templatePtr}`}
      label="Template"
      type="select"
      value={templateId}
      options={templateOptions}
      unsaved={live.changed(g.file, templatePtr)}
      onvalue={(v) => {
        note = '';
        setTemplate(v);
      }}
    >
      {#snippet tip()}A <b>List</b> shows one copy of its template per item: the items of a list in
        Sources (Source: A source, From URL); none: “Nothing here yet.”
        <b>Template</b>: how each item looks. A preset fills each element from the source’s property of
        the same name: <b>image</b>, <b>body</b>, and the source’s title property for <b>title</b>.
        A part the source has no property for is left out. To show other properties,
        <b>Duplicate</b> it and pick them in the template.{/snippet}
    </Field>
    <TemplateActions
      {live}
      file={g.file}
      {templateId}
      {setTemplate}
      source={shown?.source || ''}
      bind:note
    />
  </div>

  <WidgetSource
    {g}
    {live}
    {base}
    {list}
    {shown}
    {sourceIds}
    {onsource}
    {tip}
  />

  {#if showOnlyOn}
    <div class="list-lead__show-only" data-show-only>
      <Field label="Show only items where" type="none">
        {#snippet tip()}<b>Show only</b>: of the source’s items, only those whose property has the value
          you pick (one property, one value). <b>All items</b> shows every item. Changing the items in
          Sources changes what the List shows.{/snippet}
        <div class="list-lead__show-only-row">
          <Select
            aria-label="Show only: property"
            value={showOnly.property}
            options={[
              { value: '', label: 'All items' },
              ...soFields.map((f) => ({ value: f.key, label: f.label })),
            ]}
            onchange={pickShowOnlyProperty}
          />
          <span class="list-lead__is">is</span>
          <Select
            aria-label="Show only: value"
            value={String(showOnly.value)}
            placeholder={showOnly.property ? 'Pick a value' : '—'}
            disabled={!showOnly.property}
            options={soValues.map((v) => ({
              value: v,
              label: v,
              hint: `${count(showOnly.property, v)}`,
            }))}
            onchange={pickShowOnlyValue}
          />
        </div>
      </Field>
    </div>
  {/if}

</div>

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

  .list-lead__show-only {
    @include stack(var(--space-2));
    min-width: 0;
  }

  .list-lead__show-only-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    gap: var(--space-2);
    align-items: center;
  }

  .list-lead__is {
    color: var(--c-text-quiet);
  }
</style>
