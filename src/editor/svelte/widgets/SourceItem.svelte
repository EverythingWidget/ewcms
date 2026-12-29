<script>
  import SourceField from '../sources/SourceField.svelte';
  import Select from '../controls/Select.svelte';
  import ErrorMessage from '../controls/ErrorMessage.svelte';

  let { live, context = {}, sourceIds = [], onsource } = $props();

  const rest = $derived(context.sourceRest || {});
  const ANY = '';
</script>

{#if rest.mode === 'item'}
  <SourceField
    store={live.store}
    value={{ source: rest.source.from, id: rest.source.id }}
    unsaved={live.changed(rest.file, `${rest.base}/source`)}
    {sourceIds}
    {onsource}
    itemsOf={rest.itemsOf}
    nameOf={rest.nameOf}
    onpick={(v) => rest.set(v ? { mode: 'item', from: v.source, id: v.id } : undefined)}
  />
{:else if rest.source && rest.mode !== 'url'}
  <SourceField
    store={live.store}
    mode="source"
    value={rest.source.from}
    unsaved={live.changed(rest.file, `${rest.base}/source/from`)}
    none={null}
    {sourceIds}
    {onsource}
    itemsOf={rest.itemsOf}
    onpick={(id) => id && rest.set({ ...rest.source, from: id })}
  />
{/if}

{#if rest.rows?.length}
  <p class="source-item__title">Match the URL</p>
  <div class="source-item__rules">
    {#each rest.rows as r, i (r.param)}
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
            onchange={(v) => rest.setRule(r.param, v)}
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
    message={rest.missing
      ? `[${rest.missing.param}] matches “${rest.missing.property}”, which this source doesn’t have. Pick a property, or another source. It saves as it is; ${rest.isMain ? 'no pages are built' : 'no item matches'} until then.`
      : ''}
  />
{/if}

{#if rest.showsLine && (rest.mode !== 'url' || rest.showsLine.miss)}
  <p class={['source-item__shows', rest.showsLine.miss && 'is-miss']}>
    <i
      class={['fa-solid', rest.showsLine.miss ? 'fa-triangle-exclamation' : 'fa-eye']}
      aria-hidden="true"
    ></i>
    <span>{rest.showsLine.text}</span>
  </p>
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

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
