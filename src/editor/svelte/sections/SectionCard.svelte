<script>
  import Button from '../controls/Button.svelte';
  import { ui, selectWidgets, reveal, setAnchor, hotWidget } from '../state/ui.svelte.js';
  import { range, selectedIds, toggle } from '../../overlay/multi-select.js';
  import Card from '../controls/Card.svelte';
  import InfoHelp from '../controls/InfoHelp.svelte';
  import { readingOrder } from '../../../render/layout/grid.js';
  import { widgetType } from '../../../widgets/index.js';
  import WidgetRow from '../widgets/WidgetRow.svelte';
  import WidgetMotion from '../widgets/WidgetMotion.svelte';
  import MotionElements from '../animations/MotionElements.svelte';
  import { listDrag, rowsOf } from '../controls/list-drag.svelte.js';
  import { moveWidget } from '../../overlay/layout-ops.js';

  let {
    live,
    file,
    at,
    peek = false,
    selected = false,
    unsaved = undefined,
    onselect,
    onsection,
    onopen,
    section: sectionProp,
    onreorder,
    onadd = undefined,
    motion = null,
  } = $props();

  const shown = $derived(motion?.tree?.[at]);
  const elsKey = (id) => `motion:els:${id}`;

  function motionOf(widget, j) {
    const w = shown?.widgets[j]?.id === widget.id ? shown.widgets[j] : null;
    return {
      w,
      animation: widget.motion?.animation || '',
      elements: !!w?.elements.length,
      expanded: !!ui.sections[elsKey(widget.id)],
      ontoggle: () => (ui.sections[elsKey(widget.id)] = !ui.sections[elsKey(widget.id)]),
      onreplay: () => w?.el && motion.bridge.replayOne(w.el),
    };
  }

  const s = $derived.by(() => {
    return sectionProp ?? (live.current(file)?.sections?.[at] || {});
  });
  const name = $derived((typeof s.name === 'string' && s.name.trim()) || '');
  const title = $derived(name || `Section ${at + 1}`);
  const widgets = $derived(Array.isArray(s.widgets) ? s.widgets : []);
  const n = $derived(widgets.length);
  const on = $derived(s.enabled !== false);

  let listEl = $state();
  const ld = listDrag({
    lists: () => (listEl ? [rowsOf(listEl, '[data-row]', 0)] : []),
    shape: () => widgets.map((widget) => widget.id).join(','),
    ondrop: (d) => {
      if (widgets[d.j]?.id !== d.id) return;
      if (onreorder) onreorder(d.j, d.over.to);
      else moveWidget(live.store, file, at, d.j, d.over.to);
    },
    grabbing: true,
    edgeScroll: true,
    swallowClick: true,
  });
  const drag = $derived(ld.drag);

  const ids = $derived(widgets.map((widget) => widget.id));
  const sel = $derived(selectedIds(ui));
  const elsewhere = $derived(sel.length > 0 && !sel.some((id) => ids.includes(id)));
  const blocked = $derived(ui.mod && elsewhere);

  // a widget listed after one it shows above on the page: the nearest such one listed before it
  const marks = $derived.by(() => {
    const order = readingOrder(widgets).map((w) => w.id);
    const out = {};
    widgets.forEach((w, j) => {
      const r = order.indexOf(w.id);
      if (r < 0) return;
      for (let k = j - 1; k >= 0; k--) {
        if (order.indexOf(widgets[k].id) > r) {
          out[w.id] = widgetType(widgets[k].type)?.label || widgets[k].type;
          break;
        }
      }
    });
    return out;
  });
  function pick(e, id) {
    if (e.ctrlKey || e.metaKey) {
      if (elsewhere) return;
      const next = toggle(sel, id, (x) => (ids.includes(x) ? s.id : null));
      if (!next) return;
      setAnchor(id);
      return selectWidgets(next);
    }
    if (e.shiftKey && ui.anchor && ids.includes(ui.anchor))
      return selectWidgets(range(ids, ui.anchor, id));
    setAnchor(id);
    selectWidgets([id]);
    reveal(id);
  }
</script>

<Card
  id={s.id}
  {title}
  off={!on}
  unsaved={unsaved ??
    (s?.id ? live.changedItem(file, '/sections', s.id) : live.changed(file, `/sections/${at}`))}
  class={peek && !selected ? 'is-peek' : ''}
  foot={n ? list : onadd ? empty : undefined}
  {selected}
  {onselect}
  onenter={onsection}
  end={n > 1 ? info : undefined}
></Card>

{#snippet info()}
  <InfoHelp label="About this section"
    >Widgets are listed in reading order: the order screen readers and search engines read. Where
    they show is set on the page.</InfoHelp
  >
{/snippet}

{#snippet empty()}
  <Button
    variant="ghost"
    icon="plus"
    class="empty-add"
    onclick={(e) => {
      e.stopPropagation();
      onadd();
    }}
    wide>Add widget</Button
  >
{/snippet}

{#snippet list()}
  <ul
    class="section-card__widgets"
    aria-label="Reading order of widgets of {title}"
    bind:this={listEl}
  >
    {#each widgets as widget, j (widget.id)}
      {@const mo = motion ? motionOf(widget, j) : null}
      <WidgetRow
        {widget}
        onopen={() => onopen(widget.id)}
        onselect={(e) => pick(e, widget.id)}
        open={ui.widget === widget.id || ui.multi.includes(widget.id)}
        {blocked}
        hot={ui.hot?.from === 'preview' && ui.hot.id === widget.id}
        onhover={(on) =>
          on ? hotWidget(widget.id, 'panel') : ui.hot?.id === widget.id && hotWidget(null, 'panel')}
        ongrab={(e) => ld.grab(e, { id: widget.id, j })}
        lifted={drag?.id === widget.id && drag.moving}
        dy={drag?.dy ?? 0}
        drop={ld.dropAt(j)}
        motion={mo}
        note={marks[widget.id]}
        body={mo && ui.widget === widget.id && !ui.multi.length ? motionBody : undefined}
        after={mo?.expanded && mo.elements ? elements : undefined}
      />
      {#snippet motionBody()}
        {#key widget.id}
          <WidgetMotion
            {live}
            bridge={motion.bridge}
            gsap={motion.gsap}
            cfg={motion.cfg}
            {file}
            {at}
            {j}
            el={mo.w?.el}
            onlibrary={motion.onlibrary}
          />
        {/key}
      {/snippet}
      {#snippet elements()}
        <MotionElements
          {live}
          bridge={motion.bridge}
          cfg={motion.cfg}
          items={motion.items}
          gsap={motion.gsap}
          {file}
          sections={motion.tree}
          elements={mo.w.elements}
          base="/sections/{at}/widgets/{j}"
          nested
          onlibrary={motion.onlibrary}
        />
      {/snippet}
    {/each}
  </ul>
{/snippet}

<style lang="scss">
  @use '../../styles/mixins' as *;

  :global(.empty-add) {
    margin-bottom: var(--space-3);
  }

  :global(.card[data-card] > .card__bar) {
    align-items: center;
    min-height: var(--size-row);
    padding: 0 var(--space-3);
  }

  :global(.card[data-card] .card__foot) {
    gap: 0;
    margin-top: 0;
    padding: var(--space-2) var(--space-3) 0;
  }

  :global(.card[data-card] .card__title) {
    @include ellipsis;
  }

  :global(.card[data-section^='sec-'] > .card__bar) {
    text-transform: none;
  }

  :global(.card[data-card].is-off) .section-card__widgets {
    opacity: var(--o-dim);
  }

  // a lifted row is drawn over the card's edge (its clip would cut it otherwise)
  :global(.card__clip:has(.is-lifted)) {
    overflow: visible;
  }

  .section-card__widgets {
    @include stack(var(--space-2));
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
