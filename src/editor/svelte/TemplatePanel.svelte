<script>
  import { ui, selectWidgets, openPopup } from './ui.svelte.js';
  import Field from './Field.svelte';
  import Tabs from './Tabs.svelte';
  import SectionCard from './SectionCard.svelte';
  import SectionToolbar from './SectionToolbar.svelte';
  import { openWidgets } from './modals.svelte.js';
  import { templateFile } from '../../render/files.js';
  import { schemaOf } from '../../render/schemas.js';
  import { sampleSource } from '../../widgets/list/template-preview.js';
  import { ITEM_WIDGETS, itemSection } from '../../widgets/list/item-grid.js';
  import { innerTemplates } from '../../widgets/list/nested.js';
  import { widgetType } from '../../widgets/index.js';
  import {
    STACK_TYPES,
    moveStack,
    newStackWidget,
    addAt,
    templateProperties,
  } from '../lib/item-template.js';
  import Hint from './Hint.svelte';

  let { live, bridge = null } = $props();

  const id = $derived(ui.target.id);
  const file = $derived(templateFile(id));
  const tpl = $derived.by(() => {
    return live.current(file) || null;
  });
  const section = $derived(itemSection(tpl));
  const widgets = $derived(Array.isArray(section?.widgets) ? section.widgets : []);
  const from = $derived(sampleSource(live.content, tpl));
  const schema = $derived(from ? schemaOf(live.content, from) : null);
  const used = $derived(templateProperties(widgets));
  const templates = $derived(live.content?.templates || {});
  const outer = $derived(
    Object.entries(templates).find(([, t]) => innerTemplates(t).includes(id))?.[0] || '',
  );
  const listProps = $derived(
    (schema?.properties || [])
      .filter(
        (p) =>
          p.type === 'images' || (from && Array.isArray(live.content.sources[from]?.[0]?.[p.key])),
      )
      .map((p) => [p.key, p.label || p.key]),
  );
  const TABS = [
    ['widgets', 'Widgets'],
    ['settings', 'Settings'],
  ];
  const tab = $derived.by(() => {
    const v = ui.sections[`tpltab:${id}`];
    return TABS.some(([t]) => t === v) ? v : 'widgets';
  });
  const set = (ptr, value, structure = false) =>
    live.store.set(file, ptr, value, { source: 'panel', structure });
  const setWidgets = (next) => set(ITEM_WIDGETS, next, true);
  const fresh = (type) =>
    newStackWidget(
      type,
      used[0] || schema?.title || 'title',
      'View',
      listProps[0]?.[0] || 'images',
    );
  const shownRows = () =>
    Object.fromEntries(
      [...(bridge?.doc?.querySelectorAll('.sec--item > [data-tw]') || [])].map((el) => [
        el.dataset.tw,
        {
          row: parseInt(el.style.getPropertyValue('--fr'), 10),
          rows: parseInt(el.style.getPropertyValue('--frs'), 10),
        },
      ]),
    );
  const add = (type) => {
    if (widgetType(type)?.clearsClickable) set('/clickable', false);
    const next = addAt(widgets, fresh(type), shownRows());
    setWidgets(next);
    const wid = next[next.length - 1]?.id;
    if (wid) {
      selectWidgets([wid]);
      openPopup();
    }
  };
  const ofType = (w) => widgetType(w?.type);
  const blocked = (type) => {
    const d = widgetType(type);
    if (d?.noNesting && outer) return true;
    if (d?.onePerTemplate && widgets.some((w) => ofType(w)?.onePerTemplate)) return true;
    return false;
  };
  const locksClickable = $derived(widgets.some((w) => ofType(w)?.clearsClickable));
  const card = $derived({
    id: section?.id || 'sec-tpl',
    name: (typeof tpl?.name === 'string' && tpl.name.trim()) || '',
    widgets: widgets.map((w) => (w?.role && !w.title ? { ...w, title: w.role } : w)),
  });
  const addWidget = () => openWidgets({ at: 0, types: typeTiles, onpick: (type) => pickAdd(type) });
  const typeTiles = $derived(
    STACK_TYPES.filter(([type]) => !blocked(type)).map(([type]) => {
      const d = widgetType(type) || {};
      return {
        value: type,
        label: d.label || type,
        icon: d.icon,
        line: d.line,
        sketch: d.sketch,
      };
    }),
  );
  function pickAdd(type) {
    if (blocked(type)) return;
    add(type);
  }
</script>

<Tabs
  tabs={TABS}
  value={tab}
  onpick={(v) => (ui.sections[`tpltab:${id}`] = v)}
  label="Template"
  class="page-tabs"
/>
{#if tab === 'widgets' && tpl}
  <SectionToolbar addOnly {live} {file} {bridge} onadd={addWidget} />
{/if}
<section class="ed-body tp" data-template-panel={id}>
  {#if !tpl}
    <Hint>That template no longer exists.</Hint>
  {:else if tab === 'widgets'}
    {#if outer}
      <Hint>
        This template is shown inside another List: a list here would be a third level
      </Hint>
    {/if}
    <SectionCard
      {live}
      {file}
      at={0}
      section={card}
      selected
      onselect={() => {}}
      onsection={() => {}}
      onopen={(wid) => (selectWidgets([wid]), openPopup())}
      onreorder={(from, to) => setWidgets(moveStack(widgets, from, to))}
      unsaved={live.changed(file, ITEM_WIDGETS)}
    />
  {:else if tab === 'settings'}
    <Field
      edit={`${file}#/name`}
      label="Name"
      value={tpl.name}
      help="Its name in a List’s Template picker"
      unsaved={live.changed(file, '/name')}
      onvalue={(v) => set('/name', v)}
    />
    <Field
      edit={`${file}#/clickable`}
      label="Whole item clickable"
      type="boolean"
      value={!locksClickable && tpl.clickable !== false}
      disabled={locksClickable}
      help={locksClickable
        ? 'An item that opens can’t also be a link'
        : 'The whole item opens the item’s page.'}
      unsaved={live.changed(file, '/clickable')}
      onvalue={(v) => set('/clickable', v)}
    />
    <Hint>
      {from
        ? `Preview: the first item of ${schema?.label || from}`
        : 'Preview: a sample item (no source)'}
    </Hint>
  {/if}
</section>

<style lang="scss">
  @use '../styles/mixins' as *;

  .tp {
    @include stack(var(--space-3));
    align-content: start;
  }
</style>
