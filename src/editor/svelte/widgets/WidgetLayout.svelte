<script>
  import Input from '../controls/Input.svelte';
  import { NEW_ROWS, layerWidget, linkWidget, setWidget } from '../../layout-ops.js';
  import { ASPECT_PRESETS, ASPECTS, linkOf, ratioOf, sizeOf } from '../../../render/layout/index.js';
  import { SHAPE_BOX, ratioShape } from '../../lib/ratio-shape.js';
  import { widgetType } from '../../../widgets/index.js';
  import { nameOf } from '../fields/content-groups.js';
  import { ui } from '../state/ui.svelte.js';
  import Popover from '../controls/Popover.svelte';
  import Position from '../fields/Position.svelte';
  import { fillOf, placeOfBox, placementOf, placesOf } from '../../../render/layout/place.js';
  import { scaledToFit } from '../../../render/layout/type.js';
  import Button from '../controls/Button.svelte';
  import Field from '../fields/Field.svelte';
  import InfoHelp from '../controls/InfoHelp.svelte';
  import SegmentedControl from '../controls/SegmentedControl.svelte';
  import Switch from '../controls/Switch.svelte';
  import {
    boxLabels,
    choiceValue,
    layoutOptions,
    layoutParts,
    scaleHint,
    scalePatch,
    shownRows as rowsShown,
    sizePatch,
  } from '../../widget-layout.js';
  import Hint from '../controls/Hint.svelte';

  let { live, bridge, file, at, j, id, widget } = $props();
  const uid = $props.id();

  const size = $derived(sizeOf(widget));
  const ratio = $derived(widget.aspect || '4:5');
  const set = (patch, key) => setWidget(live.store, file, at, j, patch, key);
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
  const isScaled = $derived(scaledToFit(widget));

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
      <div class="widget-layout__row">
        <div class="widget-layout__size">
          <SegmentedControl
            bind:this={sizeSeg}
            variant="compact"
            label="Size"
            options={[
              {
                value: 'auto',
                text: 'Auto height',
                icon: 'up-down',
                title: 'Auto height: as tall as its content',
              },
              {
                value: 'rows',
                text: 'Rows',
                icon: 'grip-lines',
                title: 'Size: a fixed number of rows',
              },
              {
                value: 'aspect',
                text: size === 'aspect' ? `Aspect ${ratio}` : 'Aspect none',
                icon: 'crop-simple',
                title: 'Size: its width × a ratio',
                style: 'width: 40%',
              },
            ]}
            value={size}
            onchange={setSize}
          />
          <Popover
            open={open && size === 'aspect'}
            anchor={sizeSeg?.buttonOf('aspect')}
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
        {#if parts.includes('layer')}{@render layerSet()}{/if}
      </div>
    {:else if part === 'layer'}
      {#if !parts.includes('size')}<div class="widget-layout__row">{@render layerSet()}</div>{/if}
    {:else if part === 'link'}
      {#if link}
        <Field type="none" label="Follows">
          {#snippet actions()}
            <Button variant="ghost" onclick={detach}>Detach</Button>
          {/snippet}
        </Field>
      {/if}
      <Hint>
        {#if link}{leader}, gap {link.gap}{#if link.gap === 0}
            · edges touching{/if}{:else}Free (not linked){/if}<InfoHelp label="About links"
          ><b>Linked</b>: a widget that follows another sits under it, a gap of rows apart (gap 0:
          their edges touch), and moves when it grows or moves. Leave one immediately under another
          and it is linked automatically. To link with a gap, drag the filled circle above the
          selected widget onto the empty circle under another. To unlink, use Detach on the joined
          edge or here (it stays where it is), drop the filled circle anywhere else, or click the
          line and press Delete. Desktop and Phone have their own links.</InfoHelp
        >
      </Hint>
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
      <Field label="Placement" half={placement.box}>
        {#snippet tip()}<b>Placement</b>: where the content sits inside the widget’s box. To move
          the widget itself, drag it in the preview; drag a side handle to make it wider or narrower
          (it snaps to the grid’s 120 columns); arrow keys nudge it (Shift: 5). Side by side: narrow
          each one, then drag them next to each other.{/snippet}
        <Position
          label="Placement"
          options={placesOf(placement)}
          value={placeOfBox(widget)}
          axes={placement.axes}
          disabled={fill && !placement.media}
          onchange={(place) => set({ place })}
        />
      </Field>
    {:else if part === 'scale'}
      <Field label="Shrink to fit" labelId="{uid}-scale">
        {#snippet actions()}
          <Switch
            labelledby="{uid}-scale"
            title="Shrink the whole text to fit the widget"
            checked={isScaled}
            onchange={(on) => set(scalePatch(on))}
          />
        {/snippet}
        <Hint flush class="widget-layout__scale-hint">{scaleHint(isScaled)}</Hint>
      </Field>
    {/if}
  {/each}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .widget-layout {
    margin-bottom: var(--space-4);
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

  :global(.widget-layout__scale-hint) {
    min-height: var(--size-control);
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
