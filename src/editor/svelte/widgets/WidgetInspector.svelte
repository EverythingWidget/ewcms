<script>
  import Form from '../fields/Form.svelte';
  import WidgetSource from './WidgetSource.svelte';
  import ListLead from './ListLead.svelte';
  import { hasParam, isTemplate, pageIdOf, sourceFile, templateIdOf } from '../../../render/content/files.js';
  import { resolve } from '../../../render/layout/bindings.js';
  import { PROPERTY_FITS } from '../../../render/content/property-types.js';
  import { hasItems, widgetItems, widgetFromOf } from '../../../render/layout/source.js';
  import { WIDGET_TYPES } from '../../../widgets/index.js';
  import { ui, setForm } from '../state/ui.svelte.js';
  import ViewTop from './ViewTop.svelte';
  import WidgetLayout from './WidgetLayout.svelte';
  import { widgetTabOf } from '../../forms/widget-tabs.js';
  import { widgetFormSchema } from '../../forms/schema.js';
  import { shownPlace, shownRows as rowsShown } from '../../lib/widget-layout.js';
  import { NEW_ROWS } from '../../overlay/layout-ops.js';
  import TemplateWidgetFields from '../templates/TemplateWidgetFields.svelte';
  import Hint from '../controls/Hint.svelte';
  import TableSettings from './TableSettings.svelte';
  import { layoutFlow } from './WidgetLayout.svelte';

  let {
    g,
    live,
    bridge,
    sourceIds,
    onsource,
    onback,
    bare = false,
    popup = undefined,
    card = undefined,
    focus = undefined,
  } = $props();

  const tab = $derived(widgetTabOf(ui.form));
  const pickTab = (v) => setForm(g.id + '/' + v);
  const { at, j, section } = $derived(g.widget);
  const formFile = $derived(g.formFile || g.file);
  const base = $derived(g.base || `/sections/${section}/widgets/${g.id}`);
  const widget = $derived(live.copy(formFile, base) || {});
  const type = $derived(WIDGET_TYPES[g.type] || {});
  const itemTpl = $derived(!!templateIdOf(g.file));

  const pageId = $derived(pageIdOf(g.file, live.files) || '');
  const source = $derived.by(() => {
    const v = live.get(formFile, `${base}/source`);
    return v && typeof v === 'object' ? structuredClone(v) : null;
  });
  const showOnly = $derived.by(() => {
    const v = live.get(formFile, `${base}/config/showOnly`);
    return v && typeof v === 'object' ? structuredClone(v) : null;
  });
  const shown = $derived.by(() => {
    const route = live.routeOf(ui.path);
    const at =
      hasParam(pageId) && route?.id === pageId ? route : { params: {}, source: from };
    const hook = type.showOnly ? { showOnly: type.showOnly } : null;
    return widgetItems(live.ctx, at, { source, config: { showOnly } }, hook);
  });
  const item = $derived(shown.item);
  const from = $derived(widgetFromOf(live.content, g.file, { source }));
  const schema = $derived.by(() => {
    return from ? live.schema(sourceFile(from)) : null;
  });
  const isMain = $derived.by(() => {
    return isTemplate(pageId) && live.get(g.file, '/main') === g.id;
  });
  const line = (v) =>
    typeof v === 'string' || typeof v === 'number'
      ? String(v)
      : Array.isArray(v)
        ? `${v.length} items`
        : '';
  const sourced = $derived(hasItems(live.content, { ...widget, source }));
  const bindings = $derived({
    properties: (propertyType) =>
      (schema?.properties || [])
        .filter((f) => (PROPERTY_FITS[propertyType] || []).includes(f.type))
        .sort((a, b) => (b.key === schema.title) - (a.key === schema.title))
        .map((f) => ({
          value: f.key,
          label: f.key,
          hint: (item && line(item[f.key])) || f.label || f.type,
        })),
    resolved: (f) => {
      const v = resolve(live.get(f.file, f.ptr), {
        item,
        keys: new Set((schema?.properties || []).map((p) => p.key)),
        sources: live.content?.sources,
        def: { type: f.type },
      });
      return typeof v === 'string' || typeof v === 'number' ? String(v) : '';
    },
    lists: Object.keys(live.content?.sources || {}),
    listItems: type.list ? (shown.items?.length ?? 0) : null,
    names: new Set([
      ...(schema?.properties || []).map((f) => f.key),
      ...Object.keys(item || {}),
      ...(type.list ? ['items'] : []),
    ]),
    itemLabel: item && schema ? (schema.title && line(item[schema.title])) || from : from,
    item,
    items: shown.items?.length ?? 0,
  });
  const showLead = $derived(
    !type.pageItem &&
      !!(
        type.list ||
        type.item ||
        type.listLead ||
        (!type.tableSettings && g.fields.some((f) => f.propertyType)) ||
        widget.source
      ),
  );
  const formSchema = $derived({
    ...widgetFormSchema(widget, g.formParts || ['sections', section, 'widgets', g.id], formFile),
    title: g.name || g.title,
    surface: popup ? 'popup' : 'inline',
    element: g.id,
  });
  const phoneView = $derived(ui.viewport === 'phone');
  const layoutShown = $derived(tab === 'layout');
  const placeShown = $derived.by(() => {
    ui.previewVersion;
    layoutFlow.n;
    live.content;
    return shownPlace(bridge?.doc, g.id, phoneView, layoutShown);
  });
  const placeRows = $derived.by(() => {
    ui.previewVersion;
    layoutFlow.n;
    live.content;
    return rowsShown(bridge?.doc, g.id, widget, phoneView, NEW_ROWS);
  });
</script>

{#if !bare}<ViewTop {bridge} id={g.id} {onback} />{/if}

<div class={['widget-inspector', bare && 'widget-inspector--bare']}>
  {#if !bare}
    <div class="widget-inspector__head">
      <span class="widget-inspector__title">
        {g.title}
        {#if g.name}<strong>{g.name}</strong>{/if}
      </span>
      {#if isMain}<span class="widget-inspector__badge" title="The page’s main widget: it decides which pages exist"
          >Main</span
        >{/if}
    </div>
  {/if}

  <WidgetLayout
    {live}
    {bridge}
    file={g.file}
    {at}
    {j}
    id={g.id}
    {widget}
  />

  <Form
    schema={formSchema}
    {live}
    {bridge}
    {sourceIds}
    {onsource}
    {tab}
    ontab={pickTab}
    onclose={onback}
    tone="widget"
    {popup}
    {card}
    {focus}
    label={g.title}
    icon={g.icon}
    iconTitle={g.title}
    tabsClass="widget-inspector__tabs"
    customTabs={itemTpl ? ['content'] : []}
    group={{ id: g.id, type: g.type, widget: g.widget }}
    bindings={sourced ? bindings : null}
    context={{
      widget,
      shown: placeShown,
      shownRows: placeRows,
      at,
      j,
      id: g.id,
      file: g.file,
    }}
    slots={{
      ...(showLead || type.hint ? { lead } : {}),
      ...(type.tableSettings ? { table: tableSlot } : {}),
      link: linkSlot,
      layer: layerSlot,
    }}
  >
    {#snippet children(open)}
      {#if itemTpl && open === 'content'}
        <div class="widget-inspector__body">
          <TemplateWidgetFields {live} {bridge} file={g.file} {j} />
        </div>
      {/if}
    {/snippet}
  </Form>
</div>

{#snippet linkSlot()}
  <WidgetLayout {live} {bridge} file={g.file} {at} {j} id={g.id} {widget} part="link" />
{/snippet}

{#snippet layerSlot()}
  <WidgetLayout {live} {bridge} file={g.file} {at} {j} id={g.id} {widget} part="layer" />
{/snippet}

{#snippet tableSlot()}
  <TableSettings {live} file={formFile} {base} {widget} />
{/snippet}

{#snippet lead()}
  {#if type.hint}
    <Hint data-text-hint>{type.hint}</Hint>
  {/if}
  {#if showLead}
    {#if type.listLead}
      <ListLead {g} {live} {base} list={!!type.list} {shown} {sourceIds} {onsource} />
    {:else}
      <WidgetSource {g} {live} {base} list={!!type.list} {shown} {sourceIds} {onsource} />
    {/if}
  {/if}
{/snippet}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .widget-inspector {
    padding: var(--space-3) 0;
    border-radius: var(--radius-lg);
    background: var(--c-card);
  }

  .widget-inspector:not(.widget-inspector--bare) {
    @include surface(var(--c-card), $quiet: 45%);
  }

  .widget-inspector--bare {
    padding: 0;
    border-radius: 0;
    background: none;
  }

  .widget-inspector__head {
    @include row(var(--space-2));
    margin-bottom: var(--space-3);
    padding-inline: var(--space-3);
  }

  .widget-inspector__title {
    @include row(var(--space-2));
    min-width: 0;
    font-size: var(--fs-base);

    strong {
      @include ellipsis;
      color: var(--c-link);
      font-weight: var(--fw-regular);
    }
  }

  .widget-inspector__badge {
    margin-inline-start: auto;
    padding: 0 var(--space-2);
    border-radius: var(--radius-pill);
    color: var(--c-widget-accent);
    font-size: var(--fs-xs);
    line-height: var(--lh-16);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--c-widget-accent) 45%, transparent);
  }

  .widget-inspector :global(.widget-inspector__tabs) {
    margin-bottom: var(--space-4);
  }

  .widget-inspector__body {
    min-width: 0;
  }
</style>
