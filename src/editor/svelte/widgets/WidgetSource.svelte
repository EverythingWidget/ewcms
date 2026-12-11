<script>
  import Field from '../fields/Field.svelte';
  import { tick } from 'svelte';
  import SourceField from '../sources/SourceField.svelte';
  import Select from '../controls/Select.svelte';
  import { ui } from '../state/ui.svelte.js';
  import { openItemDialog } from '../dialogs/dialogs.svelte.js';
  import { schemaFor, itemName } from '../sources/source-items.js';
  import { plural } from '../../lib/format.js';
  import { isTemplate, pageIdOf, paramsOf, sourceFile } from '../../../render/files.js';
  import {
    mainProblem,
    pageSourceOf,
    sourceOf,
    urlSource,
    widgetFromOf,
  } from '../../../render/layout/source.js';
  import { isPropertySegment, isSegments, segmentText } from '../../../render/layout/segments.js';
  import { defaultProperty, hasProperty, ruleOf, ID } from '../../../render/query.js';
  import { MATCH_TYPES } from '../../../render/property-types.js';
  import SegmentedControl from '../controls/SegmentedControl.svelte';
  import Switch from '../controls/Switch.svelte';
  import Hint from '../controls/Hint.svelte';
  import ErrorRow from '../controls/ErrorRow.svelte';

  let {
    g,
    live,
    base,
    list = false,
    shown,
    sourceIds,
    onsource,
    tip: tip_ = null,
  } = $props();

  const NO_PARAMS = 'This page’s slug has no params to match';
  const NO_SOURCES = 'No sources yet: make one with A source on a List, or in Sources (Areas)';
  const ANY_WHY =
    'Not on the main widget: it decides which pages exist, so each URL must match real items (no match shows the 404 page). A param it ignores would make the same page under many addresses.';
  const MATCHABLE = [...MATCH_TYPES, 'select'];
  const ANY = '';

  const pageId = $derived(pageIdOf(g.file, live.files) || '');
  const params = $derived(isTemplate(pageId) ? paramsOf(pageId) : []);
  const source = $derived.by(() => {
    const v = live.get(g.file, `${base}/source`);
    return sourceOf({ source: v }) ? structuredClone(v) : null;
  });
  const mode = $derived(source?.mode ?? 'none');
  const MODES = $derived([
    ['url', 'From URL'],
    list ? ['all', 'A source'] : ['item', 'Item'],
    ['none', 'None'],
  ]);
  const routeFrom = $derived(pageSourceOf(live.content, pageId));
  const from = $derived(widgetFromOf(live.content, g.file, { source }));
  const schema = $derived.by(() => {
    return from ? live.schema(sourceFile(from)) : null;
  });
  const itemsOf = (id) => {
    const items = live.get(sourceFile(id), '/items');
    return Array.isArray(items) ? items : [];
  };
  const nameOf = (id, it) => itemName(it, schemaFor(live.store, sourceFile(id)));

  const mainId = $derived.by(() => {
    return live.get(g.file, '/main');
  });
  const isMain = $derived(params.length > 0 && mainId === g.id);
  const problem = $derived(isMain ? mainProblem(live.content, pageId) : null);
  const built = $derived(
    isMain && !problem ? live.routes.filter((r) => r.id === pageId && !r.unbuilt).length : 0,
  );
  const mainHint = $derived.by(() => {
    if (isMain && problem) return { text: problem.message, warn: true };
    if (isMain) {
      const how =
        list || params.length > 1 ? 'A page if at least one item matches' : 'A page per item';
      return { text: `${how} · ${plural(built, 'page')} built`, warn: false };
    }
    return mainId
      ? { text: 'Off: the page’s main widget is another one', warn: false }
      : { text: 'Off: no widget is the main widget, so no pages are built', warn: true };
  });

  const set = (next) =>
    live.store.set(g.file, `${base}/source`, next ?? undefined, {
      source: 'panel',
      structure: true,
    });
  const firstFrom = () => from || sourceIds.find((id) => itemsOf(id).length) || sourceIds[0] || '';
  function pickMode(m) {
    if (m === mode) return;
    const apply = (from = firstFrom()) => {
      if (m === 'none') return toNone();
      if (m === 'all') return set({ mode: 'all', from });
      if (m === 'url') return set(urlSource(live.content, routeFrom, params));
      const it = shown?.item ?? itemsOf(from).find((i) => typeof i?.id === 'string');
      if (it) set({ mode: 'item', from, id: it.id });
    };
    const run = (from) => apply(from);
    // no source yet: the picker offers New source, and the List shows the one made
    if (m === 'all' && !firstFrom())
      return openItemDialog({
        mode: 'source',
        value: '',
        none: null,
        sourceIds,
        itemsOf,
        nameOf,
        onpick: (id) => id && run(id),
        onsource,
        label: 'Source list',
      });
    run();
  }
  function toNone() {
    const sources = live.content?.sources || {};
    const keys = new Set((schema?.properties || []).map((f) => f.key));
    const scope = { item: shown?.item, keys, sources };
    const own = (v, key) => {
      if (isSegments(v)) {
        const parts = v.map((p) =>
          isPropertySegment(p) && !Array.isArray(sources[p.property])
            ? { ...(p.marks ? { marks: p.marks } : {}), t: segmentText(p, scope) }
            : p,
        );
        if (key === 'text') return parts.filter((p) => !('t' in p) || p.t);
        return parts.some(isPropertySegment) ? parts : parts.map((p) => p.t).join('');
      }
      if (Array.isArray(v)) return v.map((x) => own(x));
      if (v && typeof v === 'object')
        return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, own(x, k)]));
      return v;
    };
    const widget = live.get(g.file, base) || {};
    live.store.batch(
      () => {
        set(undefined);
        for (const [k, v] of Object.entries(widget))
          if (k !== 'source' && JSON.stringify(v).includes('"property"'))
            live.store.set(g.file, `${base}/${k}`, own(structuredClone(v)), {
              source: 'panel',
              structure: true,
            });
      },
      { source: 'panel' },
    );
  }
  function setRule(param, property) {
    const rules = params
      .map((p) =>
        p === param ? (property === ANY ? null : { param, property }) : ruleOf(source.where, p),
      )
      .filter(Boolean);
    set({ ...source, where: { op: 'and', rules } });
  }
  function setMain(on) {
    live.store.batch(
      () => {
        if (on && mode !== 'url') set(urlSource(live.content, routeFrom, params));
        live.store.set(g.file, '/main', on ? g.id : undefined, {
          source: 'panel',
          structure: true,
        });
      },
      { source: 'panel' },
    );
  }

  const properties = $derived([
    ID,
    ...(schema?.properties || [])
      .filter((f) => !f.list && MATCHABLE.includes(f.type ?? 'text'))
      .map((f) => f.key),
  ]);
  const rows = $derived(
    mode !== 'url'
      ? []
      : params.map((p) => {
          const rule = ruleOf(source.where, p);
          const missing = !!rule && !hasProperty(schema, rule.property);
          const own = properties.map((f) => ({
            value: f,
            label: f,
            hint: f === p ? 'same name' : f === ID ? 'default' : '',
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
    if (!at || at.widget !== g.id || !el) return;
    ui.focusParam = null;
    tick().then(() => {
      const row = at.param && el.querySelector(`[data-param="${CSS.escape(at.param)}"]`);
      const target = row?.querySelector('.select') || el.querySelector('.segmented-control__btn.is-selected');
      (row || el).scrollIntoView({ block: 'center', behavior: 'smooth' });
      target?.focus({ preventScroll: true });
    });
  });
</script>

<div class="widget-source" bind:this={el}>
  <Field label="Source">
    {#snippet tip()}{#if tip_}{@render tip_()}{:else}<b>Source</b>: where this widget can take
        values from instead of you typing them, e.g. a name from a list in Sources, shown where its
        text has <b>{'{name}'}</b>. <b>None</b>: only what you type (most widgets).
        <b>Item</b>: one entry you pick from a list in Sources.
        <b>From URL</b>: the entry the page’s URL names (only on a [param] page, such as
        /team/[person]/).{/if}{/snippet}
    <SegmentedControl
      label="Source"
      options={MODES.map(([m, text]) => {
        const noParams = m === 'url' && !params.length;
        const noSources = m === 'item' && !sourceIds.length;
        return {
          value: m,
          text,
          off: noParams || noSources,
          title: noParams ? NO_PARAMS : noSources ? NO_SOURCES : undefined,
        };
      })}
      value={mode}
      onchange={pickMode}
    />
  </Field>

  {#if mode === 'item'}
    <SourceField
      store={live.store}
      value={{ source: source.from, id: source.id }}
      unsaved={live.changed(g.file, `${base}/source`)}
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
      unsaved={live.changed(g.file, `${base}/source/from`)}
      none={null}
      {sourceIds}
      {onsource}
      {itemsOf}
      onpick={(id) => id && set({ ...source, from: id })}
    />
  {/if}

  {#if rows.length}
    <p class="widget-source__title">Match the URL</p>
    <div class="widget-source__rules">
      {#each rows as r, i (r.param)}
        <div class="widget-source__rule" data-param={r.param}>
          <span class="widget-source__and">{i ? 'and' : 'where'}</span>
          <span class="widget-source__param">[{r.param}]</span>
          <span class="widget-source__eq">=</span>
          <div
            class={['widget-source__property', r.property !== ANY && 'is-param', r.missing && 'is-missing']}
          >
            <Select
              aria-label="The property [{r.param}] matches"
              value={r.property}
              options={r.options}
              onchange={(v) => setRule(r.param, v)}
            >
              {#snippet selected(o)}
                {o.value === ANY ? 'Any (not filtered)' : o.label}{#if r.missing}<span
                    class="widget-source__how is-err">· not in this source</span
                  >{:else if r.how}<span class="widget-source__how">· {r.how}</span>{/if}
              {/snippet}
            </Select>
          </div>
        </div>
      {/each}
    </div>
    <ErrorRow
      message={missing
        ? `[${missing.param}] matches “${missing.property}”, which this source doesn’t have. Pick a property, or another source. It saves as it is; ${isMain ? 'no pages are built' : 'no item matches'} until then.`
        : ''}
    />
  {/if}

  {#if showsLine && (mode !== 'url' || showsLine.miss)}
    <p class={['widget-source__shows', showsLine.miss && 'is-miss']}>
      <i
        class={['fa-solid', showsLine.miss ? 'fa-triangle-exclamation' : 'fa-eye']}
        aria-hidden="true"
      ></i>
      <span>{showsLine.text}</span>
    </p>
  {/if}

  {#if params.length}
    <hr class="widget-source__line" />
    <Field label="Main widget" type="none" wrap>
      {#snippet labelContent()}
        <span class="widget-source__main"><i class="fa-solid fa-star" aria-hidden="true"></i>Main widget</span>
      {/snippet}
      {#snippet actions()}
        <Switch
          label="Main widget"
          title="The main widget decides which pages this page builds"
          checked={isMain}
          onchange={setMain}
        />
      {/snippet}
    </Field>
    <Hint class={['widget-source__hint', mainHint.warn && 'is-warn']}>{mainHint.text}</Hint>
  {/if}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .widget-source {
    @include stack(var(--space-3));
    grid-column: 1 / -1;
  }

  .widget-source__title {
    @include muted;
    margin: 0;
    @include label-caps;
  }

  .widget-source__rules {
    @include stack(var(--space-1));
  }

  .widget-source__rule {
    @include row(var(--space-2));
    height: var(--size-control);
  }

  .widget-source__and {
    @include muted;
    flex: none;
    width: 40px;
    @include label-caps;
  }

  .widget-source__param {
    flex: none;
    min-width: 72px;
    color: var(--c-widget-accent);
  }

  .widget-source__eq {
    @include muted;
    flex: none;
  }

  .widget-source__property {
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

  .widget-source__how {
    @include muted;
    margin-left: var(--space-1);
    font-size: var(--fs-xs);

    &.is-err {
      color: var(--c-error);
    }
  }

  .widget-source__shows {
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

  .widget-source__line {
    width: 100%;
    margin: 0;
    border: 0;
    border-top: 1px solid transparent;
  }

  .widget-source__main {
    @include row(var(--space-2));

    i {
      color: var(--c-widget-accent);
      font-size: var(--fs-2xs);
    }
  }

  :global(.widget-source__hint) {
    margin: calc(-1 * var(--space-2)) 0 0;
  }

  :global(.widget-source__hint.is-warn) {
    color: var(--c-notice);
  }
</style>
