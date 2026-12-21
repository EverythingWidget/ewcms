<script>
  import Field from '../fields/Field.svelte';
  import Form from '../fields/Form.svelte';
  import { templateWidgetFormSchema } from '../../forms/panels.js';
  import MissingField from '../fields/MissingField.svelte';
  import TemplateActions from './TemplateActions.svelte';
  import { sourceIds as sourceIdsOf, templateIdOf } from '../../../render/content/files.js';
  import { schemaOf } from '../../../render/content/schemas.js';
  import { sampleSource } from '../../../widgets/list/template-preview.js';
  import { ITEM_WIDGETS, itemSection } from '../../../widgets/list/item-grid.js';
  import { templatePickerGroups } from '../../../widgets/list/presets.js';
  import { templateFields, widgetType } from '../../../widgets/index.js';
  import { innerChoice, innerTemplates } from '../../../widgets/list/nested.js';
  import { MIN_TEXT_PX, sizeLine, textSizes } from '../../lib/small-text.js';
  import Hint from '../controls/Hint.svelte';
  import { ITEM_LINK, itemSubPages } from '../../../widgets/list/item-link.js';
  import {
    ITEMS_FROM,
    innerSourceFor,
    TEMPLATE_MISSING,
    templateProperties,
  } from '../../lib/item-template.js';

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

  const id = $derived(templateIdOf(file) || '');
  const tpl = $derived.by(() => {
    return live.current(file) || null;
  });
  const section = $derived(itemSection(tpl));
  const widgets = $derived(Array.isArray(section?.widgets) ? section.widgets : []);
  const w = $derived(widgets[j] || {});
  const b = $derived(`${ITEM_WIDGETS}/${j}`);
  const from = $derived(sampleSource(live.content, tpl));
  const schema = $derived(from ? schemaOf(live.content, from) : null);
  const own = $derived((schema?.properties || []).map((p) => p.key));
  const used = $derived(templateProperties(widgets));
  const EXTRA = [
    { value: 'number', label: 'Number (01, 02 …)' },
    { value: 'back', label: 'Back (the page around it)' },
  ];
  const properties = $derived([
    ...[...new Set([...own, ...used])]
      .filter((k) => !EXTRA.some((x) => x.value === k) || own.includes(k))
      .map((k) => ({ value: k, label: k })),
    ...EXTRA.filter((x) => !own.includes(x.value)),
  ]);
  const names = $derived(new Set(properties.map((x) => x.value)));

  const templates = $derived(live.content?.templates || {});
  const outer = $derived(
    Object.entries(templates).find(([, t]) => innerTemplates(t).includes(id))?.[0] || '',
  );
  const parentFrom = $derived(outer ? sampleSource(live.content, templates[outer]) : '');
  const parentKeys = $derived(
    parentFrom ? (schemaOf(live.content, parentFrom)?.properties || []).map((p) => p.key) : [],
  );
  const allProperties = $derived([
    ...properties,
    ...parentKeys.map((k) => ({ value: `parent:${k}`, label: `parent: ${k}` })),
  ]);
  const listProps = $derived(
    (schema?.properties || [])
      .filter(
        (p) =>
          p.type === 'images' || (from && Array.isArray(live.content.sources[from]?.[0]?.[p.key])),
      )
      .map((p) => [p.key, p.label || p.key]),
  );
  const sourceIds = $derived(sourceIdsOf(live.store.current));
  const propsOf = (src) =>
    (schemaOf(live.content, src)?.properties || []).map((p) => [p.key, p.label || p.key]);
  const innerOptions = $derived(
    templatePickerGroups(
      Object.entries(templates)
        .filter(([t]) => t !== id && innerChoice(templates, id, t) !== 'loop')
        .map(([t, tp]) => {
          const choice = innerChoice(templates, id, t);
          const o = { value: t, label: tp.name || t };
          if (choice === 'deep')
            return { ...o, disabled: true, hint: 'It holds a list: a third level' };
          if (choice === 'opens')
            return { ...o, disabled: true, hint: 'Its items open: not inside a List' };
          return o;
        }),
    ),
  );
  const detailsOptions = $derived(
    Object.entries(templates)
      .filter(([t]) => t !== id)
      .map(([t, tp]) =>
        itemSection(tp)?.widgets?.some?.((x) => widgetType(x?.type)?.templateOnly)
          ? [t, tp.name || t, { disabled: true, hint: 'It has Summary and details of its own' }]
          : [t, tp.name || t],
      ),
  );

  const wAt = (ptr) =>
    ptr
      .split('/')
      .slice(1)
      .reduce((o, k) => o?.[k], tpl) || {};
  const set = (ptr, value, structure = false) =>
    live.store.set(file, ptr, value, { source: 'panel', structure });
  function setInner(ptr, mode) {
    const prev = wAt(ptr).source || {};
    set(
      `${ptr}/source`,
      innerSourceFor(mode, prev, {
        listProperty: listProps[0]?.[0] || 'images',
        source: from || sourceIds[0] || '',
        own: 'id',
      }),
      true,
    );
  }
  function setRule(ptr, key, v) {
    const where = structuredClone(wAt(ptr).source?.where || { op: 'and', rules: [{}] });
    where.rules[0] = { ...where.rules[0], [key]: v };
    set(`${ptr}/source/where`, where, true);
  }
  const fields = $derived(templateFields(widgetType(w.type)));
  const roleSchema = $derived(
    templateWidgetFormSchema(file, b, w, {
      join: !!widgetType(w.type)?.inTemplate?.join && w.join !== undefined,
    }),
  );
  let note = $state('');

  const at = (obj, path) => path.split('/').reduce((o, k) => o?.[k], obj);
  const valueOf = (f) => (f.value ? f.value(w) : at(w, f.key));
  const helpOf = (f) => (typeof f.help === 'function' ? f.help(w) : f.help);
  const disabledOf = (f) => (typeof f.disabled === 'function' ? f.disabled(w) : !!f.disabled);
  function optionsOf(f) {
    const name = f.options;
    const empty = f.empty != null ? [['', f.empty]] : [];
    if (Array.isArray(name)) return [...empty, ...name];
    if (name === 'itemsFrom') return ITEMS_FROM;
    if (name === 'listProps')
      return listProps.length ? listProps : [['', 'No list property in the sample']];
    if (name === 'sources') return sourceIds.map((n) => [n, schemaOf(live.content, n)?.label || n]);
    if (name === 'innerTemplates') return innerOptions;
    if (name === 'detailsTemplates') return [...empty, ...detailsOptions];
    if (name === 'propertiesOrSummary')
      return [['', 'What the summary shows'], ...properties.map((x) => [x.value, x.label])];
    return empty;
  }
  const isButtonLink = (f) => f.itemLinkChoice;
  // a Button's link: "Item's link" first, so each card's button uses that card's own link
  const linkProperties = $derived([
    { value: ITEM_LINK, label: 'Item’s link', choice: true },
    ...allProperties,
  ]);
  const subPages = $derived(itemSubPages(live.content, from));
  const subPageOptions = $derived.by(() => {
    const opts = [['', 'None (item page)'], ...subPages.map((p) => [p.pid, p.title])];
    if (w.sub && !subPages.some((p) => p.pid === w.sub))
      opts.push([w.sub, `Missing page (${w.sub})`]);
    return opts;
  });
  const shownValue = (f) =>
    isButtonLink(f) && w.itemLink === true ? [{ property: ITEM_LINK }] : valueOf(f);
  function writeField(f, v) {
    if (isButtonLink(f)) {
      const itemLink = Array.isArray(v) && v.length === 1 && v[0]?.property === ITEM_LINK;
      return live.store.batch(
        () => {
          set(`${b}/itemLink`, itemLink ? true : undefined, true);
          if (!itemLink) set(`${b}/sub`, undefined, true);
          set(`${b}/config/link`, itemLink ? undefined : f.write ? f.write(v) : v, true);
        },
        { source: 'panel' },
      );
    }
    if (f.replace === 'source') {
      setInner(b, v);
      return;
    }
    set(`${b}/${f.key}`, f.write ? f.write(v) : v, !!f.structure);
  }
</script>

<div class="template-widget-fields">
  <Hint
    flush
    class={['template-widget-fields__size', sizes[w.id] < MIN_TEXT_PX && 'template-widget-fields__size--warn']}
    data-text-size={w.id}
  >
    {sizeLine(sizes[w.id]) || 'No text in the preview'}
  </Hint>
  <Form schema={roleSchema} {live} transient />
  {#if widgetType(w.type)?.inTemplate?.missing}
    <MissingField
      edit={`${file}#${b}/config/missing`}
      value={w.config?.missing || ''}
      options={TEMPLATE_MISSING}
      inherit
      onvalue={(v) => set(`${b}/config/missing`, v || undefined, true)}
    />
  {/if}
  {#each fields as f (f.key || f.type)}
    {#if f.type === 'match'}
      {@const src = w.source || {}}
      {@const mode = src.mode === 'item' ? 'all' : src.mode}
      <div class="template-widget-fields__match">
        <Field
          edit={`${file}#${b}/source/where/rules/0/property`}
          label={f.theirs}
          type="select"
          value={src.where?.rules?.[0]?.property || ''}
          options={propsOf(src.from)}
          disabled={mode !== 'match'}
          onvalue={(v) => setRule(b, 'property', v)}
        />
        <span class="template-widget-fields__is">{f.between}</span>
        <Field
          edit={`${file}#${b}/source/where/rules/0/parent`}
          label={f.ours}
          type="select"
          value={src.where?.rules?.[0]?.parent || ''}
          options={propsOf(from)}
          disabled={mode !== 'match'}
          onvalue={(v) => setRule(b, 'parent', v)}
        />
      </div>
    {:else if f.editTemplate}
      {@const tid = valueOf(f) || ''}
      <div class="template-widget-fields__template" data-template-picker>
        <Field
          edit={`${file}#${b}/${f.key}`}
          label={f.label}
          type={f.type || 'text'}
          value={tid}
          options={optionsOf(f)}
          disabled={disabledOf(f)}
          hint={helpOf(f)}
          onvalue={(v) => {
            note = '';
            writeField(f, v);
          }}
        />
        <TemplateActions
          {live}
          {file}
          templateId={tid}
          setTemplate={(id) => writeField(f, id)}
          source={from || ''}
          withFile="template"
          bind:note
        />
      </div>
    {:else}
      <Field
        edit={`${file}#${b}/${f.key}`}
        label={f.label}
        type={f.type || 'text'}
        properties={f.properties
          ? f.itemLinkChoice
            ? linkProperties
            : allProperties
          : null}
        value={shownValue(f)}
        names={f.properties ? names : null}
        formats={!!f.properties}
        itemLabel={f.properties ? from : ''}
        options={optionsOf(f)}
        disabled={disabledOf(f)}
        hint={helpOf(f)}
        onvalue={(v) => writeField(f, v)}
      />
      {#if isButtonLink(f) && w.itemLink === true}
        <Field
          edit={`${file}#${b}/sub`}
          label="Sub-page"
          type="select"
          value={w.sub || ''}
          options={subPageOptions}
          hint={w.sub && !subPages.some((p) => p.pid === w.sub)
            ? 'This sub-page was deleted or is not under this source’s item page'
            : subPages.length
              ? 'Opens a fixed page under each item’s page'
              : 'Add a sub-page under this source’s [param] page to link to it'}
          onvalue={(v) => set(`${b}/sub`, v || undefined, true)}
        />
      {/if}
    {/if}
  {/each}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .template-widget-fields {
    @include stack(var(--space-3));
    align-content: start;
  }

  .template-widget-fields__match {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    gap: var(--space-2);
    align-items: end;
  }

  .template-widget-fields__is {
    height: var(--size-control);
    line-height: var(--size-control);
    color: var(--c-text-quiet);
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
