<script>
  import GroupFields from '../fields/GroupFields.svelte';
  import WidgetSource from './WidgetSource.svelte';
  import ListLead from './ListLead.svelte';
  import Tabs from '../controls/Tabs.svelte';
  import { isTemplate, pageIdOf, sourceFile, templateIdOf } from '../../../render/files.js';
  import { resolve } from '../../../render/layout/bindings.js';
  import { PROPERTY_FITS } from '../../../render/property-types.js';
  import { hasItems, widgetItems, widgetFromOf } from '../../../render/layout/source.js';
  import { WIDGET_TYPES } from '../../../widgets/index.js';
  import { ui } from '../state/ui.svelte.js';
  import ViewTop from './ViewTop.svelte';
  import WidgetLayout from './WidgetLayout.svelte';
  import { WIDGET_TABS, WIDGET_TAB_KEY, widgetTabOf } from '../../widget-layout.js';
  import TemplateWidgetFields from '../templates/TemplateWidgetFields.svelte';
  import Hint from '../controls/Hint.svelte';

  let { g, live, bridge, sourceIds, onsource, onback, bare = false } = $props();

  const tab = $derived(widgetTabOf(ui.sections));
  const pickTab = (v) => (ui.sections[WIDGET_TAB_KEY] = v);
  const { at, j } = $derived(g.widget);
  const base = $derived(`/sections/${at}/widgets/${j}`);
  const widget = $derived(live.copy(g.file, base) || {});
  const type = $derived(WIDGET_TYPES[g.type] || {});
  const itemTpl = $derived(!!templateIdOf(g.file));

  const pageId = $derived(pageIdOf(g.file, live.files) || '');
  const source = $derived.by(() => {
    const v = live.get(g.file, `${base}/source`);
    return v && typeof v === 'object' ? structuredClone(v) : null;
  });
  const showOnly = $derived.by(() => {
    const v = live.get(g.file, `${base}/config/showOnly`);
    return v && typeof v === 'object' ? structuredClone(v) : null;
  });
  const shown = $derived.by(() => {
    const route = live.routeOf(ui.path);
    const at =
      isTemplate(pageId) && route?.id === pageId ? route : { params: {}, source: from };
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
  // property pickers only with items to pick from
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
      ...Object.keys(live.content?.sources || {}),
    ]),
    itemLabel: item && schema ? (schema.title && line(item[schema.title])) || from : from,
    item,
    items: shown.items?.length ?? 0,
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

  <Tabs class="widget-inspector__tabs" label="Widget" tabs={WIDGET_TABS} value={tab} onpick={pickTab} />

  <div class="widget-inspector__body">
    <div class={['widget-inspector__pane', tab !== 'layout' && 'is-hidden']} inert={tab !== 'layout'}>
      <WidgetLayout {live} {bridge} file={g.file} {at} {j} id={g.id} {widget} />
    </div>
    <div class={['widget-inspector__pane', tab !== 'content' && 'is-hidden']} inert={tab !== 'content'}>
      {#if itemTpl}
        <TemplateWidgetFields {live} {bridge} file={g.file} {j} />
      {:else}
        {#if type.hint}
          <Hint data-text-hint>{type.hint}</Hint>
        {/if}
        {#snippet lead()}
          {#if type.listLead}
            <ListLead
              {g}
              {live}
              {base}
              list={!!type.list}
              {shown}
              {sourceIds}
              {onsource}
            />
          {:else}
            <WidgetSource {g} {live} {base} list={!!type.list} {shown} {sourceIds} {onsource} />
          {/if}
        {/snippet}
        <GroupFields
          {g}
          {live}
          {bridge}
          {sourceIds}
          {onsource}
          bindings={sourced ? bindings : null}
          lead={type.list ||
          type.item ||
          type.listLead ||
          g.fields.some((f) => f.propertyType) ||
          widget.source
            ? lead
            : undefined}
        />
      {/if}
    </div>
  </div>
</div>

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
    display: grid;
    padding-inline: var(--space-3);
  }

  .widget-inspector__pane {
    grid-area: 1 / 1;
    min-width: 0;
  }

  // a child that sets visibility: visible would show through the hidden pane
  .widget-inspector__pane.is-hidden {
    visibility: hidden;
    opacity: 0;
  }
</style>
