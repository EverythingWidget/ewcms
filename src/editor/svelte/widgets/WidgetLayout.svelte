<script>
  import { untrack } from 'svelte';
  import Input from '../controls/Input.svelte';
  import { NEW_ROWS, layerWidget, linkWidget, placeAt, setWidget } from '../../overlay/layout-ops.js';
  import { shownRows as shownRowsIn } from '../../overlay/shown-rows.js';
  import { ASPECT_PRESETS, ASPECTS, COLS, MCOLS, SHOW_ON, linkOf, ratioOf, showOnOf, sizeOf } from '../../../render/layout/index.js';
  import { SHAPE_BOX, ratioShape } from '../../lib/ratio-shape.js';
  import { widgetType } from '../../../widgets/index.js';
  import { nameOf } from '../fields/content-groups.js';
  import { ui } from '../state/ui.svelte.js';
  import Popover from '../controls/Popover.svelte';
  import PlacementPicker from '../fields/PlacementPicker.svelte';
  import { fillOf, placeOfBox, placementOf, placesOf } from '../../../render/layout/place.js';
  import Button from '../controls/Button.svelte';
  import Field from '../fields/Field.svelte';
  import InfoHelp from '../controls/InfoHelp.svelte';
  import SegmentedControl from '../controls/SegmentedControl.svelte';
  import {
    boxLabels,
    widgetTabOf,
    choiceValue,
    layoutOptions,
    layoutParts,
    shownRows as rowsShown,
    sizePatch,
  } from '../../lib/widget-layout.js';
  import Hint from '../controls/Hint.svelte';
  import { grow } from '../../lib/grow.js';

  let { live, bridge, file, at, j, id, widget } = $props();

  const size = $derived(sizeOf(widget));
  const ratio = $derived(widget.aspect || '4:5');
  const set = (patch, key) => setWidget(live.store, file, at, j, patch, key);
  const SHOW_ON_LABELS = { all: 'All', desktop: 'Desktop', phone: 'Phone' };
  function setShowOn(value) {
    const { phone, ...layout } = widget.layout || {};
    set({
      showOn: value === 'all' ? undefined : value,
      ...(phone === null && { layout }),
    });
  }
  const layer = (dir) => layerWidget(live.store, file, at, j, dir);
  const link = $derived(linkOf(widget, ui.viewport === 'phone'));
  const leader = $derived.by(() => {
    if (!link) return '';
    const widget = (live.get(file, `/sections/${at}`)?.widgets || []).find(
      (w) => w?.id === link.to,
    );
    const label = [widgetType(widget?.type)?.label, widget?.role].filter(Boolean).join(' · ');
    return widget ? nameOf(widget) || label || widget.id : link.to;
  });

  const phoneView = $derived(ui.viewport === 'phone');
  // frames in a row with the same shown row before the re-measure loop stops
  const SETTLED_FRAMES = 10;
  // the preview flows its rows a moment after it loads, changes or is resized (switching to
  // Phone), so what it shows is re-read when a shown row (--fr) is written
  let flowed = $state(0);
  // only while the Layout tab shows: the Content tab keeps this pane mounted but hidden
  const layoutShown = $derived(widgetTabOf(ui.form) === 'layout');
  const phoneNow = () => ui.viewport === 'phone';
  $effect(() => {
    void ui.previewVersion;
    void ui.viewport;
    if (!layoutShown) return;
    const doc = bridge?.doc;
    if (!doc?.documentElement) return;
    let queued = false;
    const seen = new WeakMap();
    const rowOf = (el) =>
      el.style.getPropertyValue('--fr') + '/' + el.style.getPropertyValue('--frs');
    for (const el of doc.querySelectorAll('[style*="--fr"]')) seen.set(el, rowOf(el));
    const mo = new MutationObserver((records) => {
      let changed = false;
      for (const r of records) {
        const now = rowOf(r.target);
        if (seen.get(r.target) !== now) changed = true;
        seen.set(r.target, now);
      }
      if (queued || !changed) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        untrack(() => flowed++);
      });
    });
    mo.observe(doc.documentElement, {
      attributes: true,
      attributeFilter: ['style'],
      childList: true,
      subtree: true,
    });
    // shown again, or the preview reloaded or switched view: re-read once
    untrack(() => flowed++);
    // a view switch resizes the preview over a short animation, and its rows flow after that:
    // re-read each frame until the shown row has stayed the same for a few frames
    const win = doc.defaultView;
    let frames = 0;
    let raf = 0;
    let last = null;
    let same = 0;
    const again = () => {
      const row = shownRowsIn(doc, [id], { phone: phoneNow() })[id]?.row ?? 0;
      same = row === last ? same + 1 : 0;
      last = row;
      if (same === 0) untrack(() => flowed++);
      if (same < SETTLED_FRAMES && ++frames < 90) raf = win.requestAnimationFrame(again);
    };
    raf = win.requestAnimationFrame(again);
    return () => {
      mo.disconnect();
      win.cancelAnimationFrame(raf);
    };
  });
  const shownPlace = $derived.by(() => {
    void live.content;
    void flowed;
    const cols = phoneView ? MCOLS : COLS;
    // the hidden Layout pane stays mounted: don't measure the preview while it is hidden; showing
    // it re-reads once
    if (!layoutShown) return { col: 1, span: 1, row: 1, cols };
    const doc = bridge?.doc;
    const el =
      doc?.querySelector(`[data-widget="${CSS.escape(id)}"]`) ||
      doc?.querySelector(`.sec--item > [data-tw="${CSS.escape(id)}"]`);
    const st = el && doc.defaultView.getComputedStyle(el);
    const col = st ? parseInt(st.getPropertyValue(phoneView ? '--mc' : '--c'), 10) : NaN;
    const span = st ? parseInt(st.getPropertyValue(phoneView ? '--ms' : '--s'), 10) : NaN;
    const row = shownRowsIn(doc, [id], { phone: phoneView })[id]?.row;
    return {
      col: Number.isInteger(col) && col > 0 ? col : 1,
      span: Number.isInteger(span) && span > 0 ? span : 1,
      row: row || 1,
      cols,
    };
  });
  const typePlace = (next) =>
    placeAt(live.store, file, at, j, next, {
      phone: phoneView,
      key: `position:${file}#${id}`,
    });
  const HINT_MS = 4000;
  let snapHint = $state('');
  let snapAt = $state('');
  let hintTimer = 0;
  function showHint(text, at) {
    snapHint = text;
    snapAt = at;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => (snapHint = ''), HINT_MS);
  }
  $effect(() => () => clearTimeout(hintTimer));
  // another widget, or the other view: the hint was about the old one
  let hintFor = null;
  $effect(() => {
    const now = id + (phoneView ? ':phone' : '');
    if (hintFor !== null && hintFor !== now) snapHint = '';
    hintFor = now;
  });
  function typeColumn(v) {
    if (!Number.isFinite(v)) return;
    const max = shownPlace.cols - shownPlace.span + 1;
    const n = Math.round(v);
    typePlace({ col: v });
    if (n > max) showHint(`Too wide to start at ${n}`, 'col');
    else if (n < 1) showHint('Columns start at 1', 'col');
    else snapHint = '';
  }
  function typeRow(v) {
    if (!Number.isFinite(v)) return;
    const n = Math.round(v);
    typePlace({ row: v });
    if (n < 1) showHint('Rows start at 1', 'row');
    else snapHint = '';
  }
  function typeWidth(v) {
    if (!Number.isFinite(v)) return;
    typePlace({ span: v });
  }
  function shownStart() {
    const el = bridge.doc?.querySelector?.(`[data-id="${CSS.escape(id)}"]`);
    const n = parseInt(el?.style.getPropertyValue('--fr') ?? '', 10);
    return Number.isInteger(n) && n > 0 ? n : undefined;
  }
  const detach = () =>
    linkWidget(live.store, file, at, j, null, 0, { phone: phoneView, row: shownStart() });

  const shownRows = () => rowsShown(bridge.doc, id, widget, phoneView, NEW_ROWS);
  function setSize(next) {
    if (next === 'aspect') open = !open || size !== 'aspect';
    else open = false;
    if (next === size) return;
    set(sizePatch(next, { rows: shownRows(), ratio }));
  }

  let open = $state(false);
  let sizeSeg = $state();
  const placement = $derived(placementOf(widget.type));
  const fill = $derived(fillOf(widget));
  const setBox = (box) => box !== (fill ? 'fill' : 'fit') && set({ box });

  const parts = $derived(layoutParts(widget.type));
  const options = $derived(
    layoutOptions(widget.type).filter((c) => !c.shownWhen || c.shownWhen(widget.config)),
  );
  const optionPtr = (c) => `/sections/${at}/widgets/${j}/config/${c.key}`;
  const wholeIn = (c, v) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
    const n = Math.min(c.max ?? Infinity, Math.max(c.min ?? 0, Math.round(v)));
    return n === (c.default ?? 0) ? undefined : n;
  };
  const setOption = (c, v) =>
    c.type === 'number'
      ? live.store.set(file, optionPtr(c), wholeIn(c, v), {
          source: 'panel',
          key: `layout:${file}#${optionPtr(c)}`,
        })
      : c.writeConfig
        ? live.store.set(
            file,
            `/sections/${at}/widgets/${j}/config`,
            c.writeConfig(widget.config, v),
            {
              source: 'panel',
              structure: true,
            },
          )
        : live.store.set(file, optionPtr(c), choiceValue(c, v), {
            source: 'panel',
            structure: true,
          });

  const RATIO_OPTIONS = ASPECT_PRESETS.map((p) => ({
    value: p.value,
    text: p.value,
    label: `${p.kind[0].toUpperCase()}${p.kind.slice(1)} ${p.value}`,
    class: ['square', 'ultrawide'].includes(p.kind) ? 'widget-layout__ratio--wide' : undefined,
  }));

  let ratioText = $state('');
  const customRatio = $derived(!!widget.aspect && !ASPECTS.includes(widget.aspect));
  function typeRatio(v) {
    ratioText = v;
    if (ratioOf(v)) set({ aspect: v.trim() }, `layout:${file}#/sections/${at}/widgets/${j}/aspect`);
  }
</script>

{#snippet layerIcon(front)}
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    {#if front}
      <rect
        x="1.5"
        y="1.5"
        width="9"
        height="9"
        rx="1.5"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-dasharray="2 1.5"
      />
      <rect x="5.5" y="5.5" width="9" height="9" rx="1.5" fill="currentColor" />
    {:else}
      <rect x="5.5" y="5.5" width="9" height="9" rx="1.5" fill="currentColor" />
      <rect
        x="1.5"
        y="1.5"
        width="9"
        height="9"
        rx="1.5"
        fill="var(--c-card)"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-dasharray="2 1.5"
      />
    {/if}
  </svg>
{/snippet}

{#snippet shapeTile(o)}
  {@const shape = ratioShape(o.value)}
  <svg class="widget-layout__shape" viewBox="0 0 {SHAPE_BOX} {SHAPE_BOX}" aria-hidden="true">
    <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx="1.5" />
  </svg>
  <span>{o.text}</span>
{/snippet}

{#snippet layerSet()}
  <SegmentedControl
    mode="buttons"
    variant="hset"
    label="Layer"
    title="Layer"
    options={[
      {
        value: 'forward',
        text: 'Bring forward',
        title: 'Bring forward (])',
        onclick: () => layer(1),
      },
      {
        value: 'backward',
        text: 'Send backward',
        title: 'Send backward ([)',
        onclick: () => layer(-1),
      },
    ]}
  >
    {#snippet content(o)}{@render layerIcon(o.value === 'forward')}{/snippet}
  </SegmentedControl>
{/snippet}

<div class="fields widget-layout">
  {#each parts as part (part)}
    {#if part === 'options'}
      {#each options as row (row.key)}
        {@const c = phoneView && row.phone ? { ...row, ...row.phone } : row}
        <Field
          edit="{file}#{optionPtr(c)}"
          label={c.label}
          type={['boolean', 'seg', 'number'].includes(c.type) ? c.type : 'select'}
          half={c.width === 'half'}
          min={c.min}
          max={c.max}
          step={c.step ?? 1}
          value={c.type === 'boolean'
            ? (widget.config?.[c.key] ?? c.default) === true
            : (widget.config?.[c.key] ?? c.default ?? (c.type === 'number' ? 0 : ''))}
          options={c.options ?? []}
          unsaved={live.changed(file, optionPtr(c))}
          onvalue={(v) => setOption(c, v)}
        />
      {/each}
    {:else if part === 'size'}
      <Field label="Size">
        {#snippet tip()}<b>Size</b>: Rows: its height in rows, Auto (as tall as its content) or
          Rows (a fixed number). Aspect ratio: its width × a ratio.{/snippet}
        <div class="widget-layout__size" bind:this={sizeSeg}>
          <SegmentedControl
            label="Size"
            options={[
              {
                value: 'rows',
                text: 'Rows',
                icon: 'grip-lines',
                title: 'Rows: Auto height or a fixed number of rows',
              },
              {
                value: 'aspect',
                text: 'Aspect ratio',
                icon: 'crop-simple',
                title: 'Aspect ratio: its width × a ratio',
              },
            ]}
            value={size === 'aspect' ? 'aspect' : 'rows'}
            onchange={(v) => (v === 'aspect' || v !== (size === 'aspect' ? 'aspect' : 'rows')) && setSize(v)}
          />
          <Popover
            open={open && size === 'aspect'}
            anchor={sizeSeg?.querySelector('.segmented-control')}
            label="Aspect ratio"
            class="widget-layout__pop"
            wholeTrigger
            onclose={() => (open = false)}
          >
            <span class="popover__head">Ratio (width:height)</span>
            <SegmentedControl
              class="widget-layout__ratios"
              variant="stacked"
              label="Aspect ratio"
              options={RATIO_OPTIONS}
              value={ratio}
              content={shapeTile}
              onchange={(r) => set({ aspect: r })}
            />
            <label class="widget-layout__line">
              <span class="widget-layout__hint">Custom</span>
              <Input
                class="widget-layout__input"
                placeholder="5:7"
                value={customRatio ? widget.aspect : ratioText}
                aria-label="Custom ratio (width:height)"
                aria-invalid={ratioText !== '' && !ratioOf(ratioText)}
                oninput={(e) => typeRatio(e.currentTarget.value)}
              />
            </label>
          </Popover>
        </div>
      </Field>
      {#if size !== 'aspect'}
        <Field bare half>
          <SegmentedControl
            variant="compact"
            label="Rows"
            options={[
              { value: 'auto', text: 'Auto', title: 'Auto height: as tall as its content' },
              { value: 'rows', text: 'Rows', title: 'Rows: a fixed number of rows' },
            ]}
            value={size === 'rows' ? 'rows' : 'auto'}
            onchange={(v) => v !== (size === 'rows' ? 'rows' : 'auto') && setSize(v)}
          />
        </Field>
        {#if size === 'rows'}
          <Field
            bare
            label="Rows"
            type="number"
            half
            min={1}
            value={shownRows()}
            onvalue={(v) => Number.isInteger(v) && v > 0 && set({ rows: v })}
          />
        {/if}
      {/if}
    {:else if part === 'layer'}
      <Field label="Layer" half={parts.includes('placement')}>
        <div class="widget-layout__row">{@render layerSet()}</div>
      </Field>
    {:else if part === 'position'}
      <Field label="Position" type="none">
        <div class="fields widget-layout__position">
          <div class="is-half widget-layout__place">
            <Field
              bare
              half
              type="number"
              label="Column"
              unit="Column"
              min={1}
              max={shownPlace.cols - shownPlace.span + 1}
              value={shownPlace.col}
              onvalue={typeColumn}
            />
            {#if snapHint && snapAt === 'col'}
              <div class="widget-layout__snap-wrap" transition:grow>
                <span class="field__hint widget-layout__snap" aria-live="polite">{snapHint}</span>
              </div>
            {/if}
          </div>
          <div class="is-half widget-layout__place">
            <Field
              bare
              half
              type="number"
              label="Row"
              unit="Row"
              min={1}
              value={shownPlace.row}
              onvalue={typeRow}
            />
            {#if snapHint && snapAt === 'row'}
              <div class="widget-layout__snap-wrap" transition:grow>
                <span class="field__hint widget-layout__snap" aria-live="polite">{snapHint}</span>
              </div>
            {/if}
          </div>
          <Field
            bare
            half
            type="number"
            label="Width"
            unit="Width"
            min={1}
            max={shownPlace.cols}
            value={shownPlace.span}
            onvalue={typeWidth}
          />
        </div>
      </Field>
    {:else if part === 'link'}
      <Field label="Follows">
        {#snippet actions()}
          {#if link}<Button variant="ghost" onclick={detach}>Detach</Button>{/if}
        {/snippet}
        <Hint flush>
          {#if link}{leader}, gap {link.gap}{#if link.gap === 0}
              · edges touching{/if}{:else}Free (not linked){/if}{#if link} · typing a row unlinks it{/if}<InfoHelp label="About links"
            ><b>Linked</b>: a widget that follows another sits under it, a gap of rows apart (gap 0:
            their edges touch), and moves when it grows or moves. Leave one immediately under another
            and it is linked automatically. To link with a gap, drag the filled circle above the
            selected widget onto the empty circle under another. To unlink, use Detach on the joined
            edge or here (it stays where it is), drop the filled circle anywhere else, or click the
            line and press Delete. Desktop and Phone have their own links.</InfoHelp
          >
        </Hint>
      </Field>
    {:else if part === 'box'}
      <Field label="Content box" half>
        <SegmentedControl
          label="Content box"
          options={boxLabels(placement).map(([value, text, title]) => ({ value, text, title }))}
          value={fill ? 'fill' : 'fit'}
          onchange={setBox}
        />
      </Field>
    {:else if part === 'placement'}
      <Field label="Placement" half>
        {#snippet tip()}<b>Placement</b>: where the content sits inside the widget’s box. To move
          the widget itself, drag it in the preview; drag a side handle to make it wider or narrower
          (it snaps to the grid’s 120 columns); arrow keys nudge it (Shift: 5). Side by side: narrow
          each one, then drag them next to each other.{/snippet}
        <PlacementPicker
          label="Placement"
          options={placesOf(placement)}
          value={placeOfBox(widget)}
          axes={placement.axes}
          disabled={fill && !placement.media}
          onchange={(place) => set({ place })}
        />
      </Field>
    {/if}
  {/each}
  <div class="widget-layout__show-on">
    <Field label="Show on" hint="Hide on phones or on desktop; hidden widgets take no rows">
      <SegmentedControl
        label="Show on"
        options={SHOW_ON.map((value) => ({ value, text: SHOW_ON_LABELS[value] }))}
        value={showOnOf(widget)}
        onchange={setShowOn}
      />
    </Field>
  </div>
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;
  .widget-layout__show-on {
    padding-top: var(--space-4);
    border-top: 1px solid var(--c-tab-line);
  }

  .widget-layout {
    margin-bottom: var(--space-4);
  }

  .widget-layout__place {
    display: flex;
    flex-direction: column;
    align-self: start;
    min-width: 0;
  }

  // same space as a field's control-to-help gap
  .widget-layout__snap-wrap {
    padding-top: var(--gap-label);
  }

  .widget-layout__row {
    display: flex;
    grid-column: 1 / -1;
    align-items: center;
    gap: var(--space-3);
  }

  .widget-layout__size {
    position: relative;
    flex: 1;
    min-width: 0;
  }

  :global(.widget-layout__pop .widget-layout__ratios) {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
  }

  :global(.widget-layout__pop .widget-layout__ratios .widget-layout__ratio--wide) {
    grid-column: 1 / -1;
  }

  .widget-layout__shape {
    width: 24px;
    height: 24px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 1.5;
  }

  .widget-layout__line {
    @include row(var(--space-2));
  }

  .widget-layout__hint {
    flex: none;
    color: var(--c-text-soft);
    font-size: var(--fs-xs);
  }

  :global(.widget-layout__input) {
    flex: 1;
    min-width: 0;
    height: var(--size-control);
  }
</style>
