<script>
  import SourceField from '../sources/SourceField.svelte';
  import Select from '../controls/Select.svelte';
  import ErrorMessage from '../controls/ErrorMessage.svelte';
  import { tick } from 'svelte';
  import { ui } from '../state/ui.svelte.js';
  import { schemaFor, itemName } from '../sources/source-items.js';
  import { hasParam, pageIdOf, paramsOf, sourceFile } from '../../../render/content/files.js';
  import { sourceOf, widgetFromOf, widgetItems } from '../../../render/layout/source.js';
  import { defaultProperty, hasProperty, ruleOf, ID } from '../../../render/content/query.js';
  import { MATCH_TYPES } from '../../../render/content/property-types.js';
  import { widgetType } from '../../../widgets/index.js';
  import { widgetBase } from '../../lib/widget-at.js';

  let { f, live, sourceIds = [], onsource } = $props();

  const ANY = '';
  const ANY_WHY =
    'Not on the main widget: it decides which pages exist, so each URL must match real items (no match shows the 404 page). A param it ignores would make the same page under many addresses.';
  const MATCHABLE = [...MATCH_TYPES, 'select'];

  const base = $derived(widgetBase(f));
  const widget = $derived(live.get(f.file, base) || {});
  const pageId = $derived(pageIdOf(f.file, live.files) || '');
  const params = $derived(hasParam(pageId) ? paramsOf(pageId) : []);
  const source = $derived.by(() => {
    const v = live.get(f.file, f.ptr);
    return sourceOf({ source: v }) ? structuredClone(v) : null;
  });
  const mode = $derived(source?.mode ?? 'none');
  const from = $derived(widgetFromOf(live.content, f.file, { source }));
  const schema = $derived(from ? live.schema(sourceFile(from)) : null);
  const itemsOf = (id) => {
    const items = live.get(sourceFile(id), '/items');
    return Array.isArray(items) ? items : [];
  };
  const nameOf = (id, it) => itemName(it, schemaFor(live.store, sourceFile(id)));
  const isMain = $derived(params.length > 0 && live.get(f.file, '/main') === widget.id);
  const list = $derived(!!widgetType(widget.type)?.list);
  const shown = $derived.by(() => {
    const route = live.routeOf(ui.path);
    const at = hasParam(pageId) && route?.id === pageId ? route : { params: {}, source: from };
    const type = widgetType(widget.type);
    const hook = type?.showOnly ? { showOnly: type.showOnly } : null;
    return widgetItems(live.ctx, at, widget, hook);
  });
  const set = (next) =>
    live.store.set(f.file, f.ptr, next ?? undefined, { source: 'panel', structure: true });
  const setRule = (param, property) => {
    const rules = params
      .map((p) =>
        p === param ? (property === ANY ? null : { param, property }) : ruleOf(source.where, p),
      )
      .filter(Boolean);
    set({ ...source, where: { op: 'and', rules } });
  };
  const properties = $derived([
    ID,
    ...(schema?.properties || [])
      .filter((x) => !x.list && MATCHABLE.includes(x.type ?? 'text'))
      .map((x) => x.key),
  ]);
  const rows = $derived(
    mode !== 'url'
      ? []
      : params.map((p) => {
          const rule = ruleOf(source.where, p);
          const missing = !!rule && !hasProperty(schema, rule.property);
          const own = properties.map((key) => ({
            value: key,
            label: key,
            hint: key === p ? 'same name' : key === ID ? 'default' : '',
          }));
          if (missing)
            own.push({ value: rule.property, label: rule.property, hint: 'not in this source' });
          return {
            param: p,
            property: rule?.property ?? ANY,
            missing,
            how: !rule
              ? ''
              : rule.property === defaultProperty(p, schema)
                ? rule.property === p
                  ? 'same name'
                  : 'default'
                : '',
            options: [
              { group: 'Match the property', options: own },
              {
                group: '',
                options: [
                  {
                    value: ANY,
                    label: 'Any',
                    hint: isMain ? '' : 'not filtered',
                    disabled: isMain,
                    note: isMain ? ANY_WHY : '',
                  },
                ],
              },
            ],
          };
        }),
  );
  const missing = $derived(rows.find((r) => r.missing));
  const unused = $derived(rows.filter((r) => r.property === ANY).map((r) => `[${r.param}]`));
  const showsLine = $derived.by(() => {
    if (!source) return null;
    const n = shown?.items.length ?? 0;
    const first = shown?.item;
    if (!n)
      return {
        text: mode === 'item' ? 'The item is missing from its source' : 'No item matches this page',
        miss: true,
      };
    if (n === 1 && first) return { text: `1 item: ${nameOf(from, first)}`, miss: false };
    const extra = unused.length ? ` (${unused.join(', ')} not used)` : '';
    const match = mode === 'all' ? `${n} items` : `${n} items match${extra}`;
    return { text: list ? match : `${match} · the properties show the first`, miss: false };
  });

  let el = $state();
  $effect(() => {
    const at = ui.focusParam;
    if (!at || at.widget !== widget.id || !el) return;
    ui.focusParam = null;
    tick().then(() => {
      const root = el.closest('.embedded-form') || el.parentElement || el;
      const row = at.param && root.querySelector(`[data-param="${CSS.escape(at.param)}"]`);
      const target =
        row?.querySelector('.select') || root.querySelector('.segmented-control__btn.is-selected');
      (row || target)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      target?.focus({ preventScroll: true });
    });
  });
</script>

<div class="source-item" bind:this={el}>
  {#if mode === 'item'}
    <SourceField
      store={live.store}
      value={{ source: source.from, id: source.id }}
      unsaved={live.changed(f.file, f.ptr)}
      {sourceIds}
      {onsource}
      {itemsOf}
      {nameOf}
      onpick={(v) => set(v ? { mode: 'item', from: v.source, id: v.id } : undefined)}
    />
  {:else if source && mode !== 'url'}
    <SourceField
      store={live.store}
      mode="source"
      value={source.from}
      unsaved={live.changed(f.file, `${base}/source/from`)}
      none={null}
      {sourceIds}
      {onsource}
      {itemsOf}
      onpick={(id) => id && set({ ...source, from: id })}
    />
  {/if}

  {#if rows.length}
    <p class="source-item__title">Match the URL</p>
    <div class="source-item__rules">
      {#each rows as r, i (r.param)}
        <div class="source-item__rule" data-param={r.param}>
          <span class="source-item__and">{i ? 'and' : 'where'}</span>
          <span class="source-item__param">[{r.param}]</span>
          <span class="source-item__eq">=</span>
          <div
            class={[
              'source-item__property',
              r.property !== ANY && 'is-param',
              r.missing && 'is-missing',
            ]}
          >
            <Select
              aria-label="The property [{r.param}] matches"
              value={r.property}
              options={r.options}
              onchange={(v) => setRule(r.param, v)}
            >
              {#snippet selected(o)}
                {o.value === ANY ? 'Any (not filtered)' : o.label}{#if r.missing}<span
                    class="source-item__how is-err">· not in this source</span
                  >{:else if r.how}<span class="source-item__how">· {r.how}</span>{/if}
              {/snippet}
            </Select>
          </div>
        </div>
      {/each}
    </div>
    <ErrorMessage
      message={missing
        ? `[${missing.param}] matches “${missing.property}”, which this source doesn’t have. Pick a property, or another source. It saves as it is; ${isMain ? 'no pages are built' : 'no item matches'} until then.`
        : ''}
    />
  {/if}

  {#if showsLine && (mode !== 'url' || showsLine.miss)}
    <p class={['source-item__shows', showsLine.miss && 'is-miss']}>
      <i
        class={['fa-solid', showsLine.miss ? 'fa-triangle-exclamation' : 'fa-eye']}
        aria-hidden="true"
      ></i>
      <span>{showsLine.text}</span>
    </p>
  {/if}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .source-item {
    display: contents;
  }

  .source-item__title {
    @include muted;
    margin: 0;
    @include label-caps;
  }

  .source-item__rules {
    @include stack(var(--space-1));
  }

  .source-item__rule {
    @include row(var(--space-2));
    height: var(--size-control);
  }

  .source-item__and {
    @include muted;
    flex: none;
    width: 40px;
    @include label-caps;
  }

  .source-item__param {
    flex: none;
    min-width: 72px;
    color: var(--c-widget-accent);
  }

  .source-item__eq {
    @include muted;
    flex: none;
  }

  .source-item__property {
    flex: 1;
    min-width: 0;
    color: var(--c-text-quiet);

    &.is-param {
      color: var(--c-widget-accent);
    }

    &.is-missing {
      color: var(--c-error);

      :global(.select) {
        box-shadow: inset 0 0 0 1px var(--c-error);
      }
    }
  }

  .source-item__how {
    @include muted;
    margin-left: var(--space-1);
    font-size: var(--fs-xs);

    &.is-err {
      color: var(--c-error);
    }
  }

  .source-item__shows {
    @include row(var(--space-2));
    @include muted;
    color: var(--c-text-quiet);
    margin: 0;
    font-size: var(--fs-sm);

    span {
      @include ellipsis;
    }

    i {
      flex: none;
      font-size: var(--fs-2xs);
    }

    &.is-miss {
      color: var(--c-notice);
    }
  }
</style>
