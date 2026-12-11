<script>
  import { ui, selectWidgets, openPopup } from '../state/ui.svelte.js';
  import SectionCard from '../sections/SectionCard.svelte';
  import SectionToolbar from '../sections/SectionToolbar.svelte';
  import { openWidgets } from '../dialogs/dialogs.svelte.js';
  import { templateFile } from '../../../render/files.js';
  import { schemaOf } from '../../../render/schemas.js';
  import { sampleSource } from '../../../widgets/list/template-preview.js';
  import { ITEM_WIDGETS, itemSection } from '../../../widgets/list/item-grid.js';
  import { innerTemplates } from '../../../widgets/list/nested.js';
  import { widgetType } from '../../../widgets/index.js';
  import {
    STACK_TYPES,
    moveStack,
    newStackWidget,
    addAt,
    templateProperties,
  } from '../../lib/item-template.js';
  import Hint from '../controls/Hint.svelte';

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

{#if tpl}
  <SectionToolbar addOnly {live} {file} {bridge} onadd={addWidget} cardName={card.name} />
{/if}
<section class="app__body template-panel" data-template-panel={id}>
  {#if !tpl}
    <Hint>That template no longer exists.</Hint>
  {:else}
    {#if outer}
      <Hint>This template is shown inside another List: a list here would be a third level</Hint>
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
  {/if}
</section>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .template-panel {
    @include stack(var(--space-3));
    align-content: start;
  }
</style>
