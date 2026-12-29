<script>
  import Input from '../controls/Input.svelte';
  import Field from './Field.svelte';
  import Popover from '../controls/Popover.svelte';
  import SegmentedControl from '../controls/SegmentedControl.svelte';
  import { ASPECT_PRESETS, ASPECTS, ratioOf, sizeOf } from '../../../render/layout/index.js';
  import { SHAPE_BOX, ratioShape } from '../../lib/ratio-shape.js';

  import { widgetBase } from '../../lib/widget-at.js';

  let {
    widget: widgetProp,
    shownRows: shownRowsProp,
    onvalue,
    label = 'Size',
    f,
    live,
    context = {},
    setValue,
  } = $props();

  const widget = $derived(
    widgetProp || (f && live ? live.get(f.file, widgetBase(f)) || {} : {}),
  );
  const shownRows = $derived(shownRowsProp ?? context.shownRows ?? 1);
  const put = (value) => (onvalue ? onvalue(value) : setValue?.(f, value));
  const size = $derived(sizeOf(widget));
  const ratio = $derived(widget.aspect || '4:5');
  let open = $state(false);
  let sizeSeg = $state();
  let ratioText = $state('');
  const customRatio = $derived(!!widget.aspect && !ASPECTS.includes(widget.aspect));
  const RATIO_OPTIONS = ASPECT_PRESETS.map((p) => ({
    value: p.value,
    text: p.value,
    label: `${p.kind[0].toUpperCase()}${p.kind.slice(1)} ${p.value}`,
    class: ['square', 'ultrawide'].includes(p.kind) ? 'aspect-field__ratio--wide' : undefined,
  }));

  function setSize(next) {
    if (next === 'aspect') open = !open || size !== 'aspect';
    else open = false;
    if (next === size) return;
    put({ size: next, rows: shownRows, aspect: ratio });
  }
  function typeRatio(v) {
    ratioText = v;
    if (ratioOf(v)) put({ aspect: v.trim() });
  }
</script>

{#snippet shapeTile(o)}
  {@const shape = ratioShape(o.value)}
  <svg class="aspect-field__shape" viewBox="0 0 {SHAPE_BOX} {SHAPE_BOX}" aria-hidden="true">
    <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx="1.5" />
  </svg>
  <span>{o.text}</span>
{/snippet}

<Field {label}>
  {#snippet tip()}<b>Size</b>: Rows: its height in rows, Auto (as tall as its content) or
    Rows (a fixed number). Aspect ratio: its width × a ratio.{/snippet}
  <div class="aspect-field__size" bind:this={sizeSeg}>
    <SegmentedControl
      {label}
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
      class="aspect-field__pop"
      wholeTrigger
      onclose={() => (open = false)}
    >
      <span class="popover__head">Ratio (width:height)</span>
      <SegmentedControl
        class="aspect-field__ratios"
        variant="stacked"
        label="Aspect ratio"
        options={RATIO_OPTIONS}
        value={ratio}
        content={shapeTile}
        onchange={(r) => put({ aspect: r })}
      />
      <label class="aspect-field__line">
        <span class="aspect-field__hint">Custom</span>
        <Input
          class="aspect-field__input"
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
      value={shownRows}
      onvalue={(v) => Number.isInteger(v) && v > 0 && put({ rows: v })}
    />
  {/if}
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .aspect-field__size {
    position: relative;
    flex: 1;
    min-width: 0;
  }

  :global(.aspect-field__pop .aspect-field__ratios) {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
  }

  :global(.aspect-field__pop .aspect-field__ratios .aspect-field__ratio--wide) {
    grid-column: 1 / -1;
  }

  .aspect-field__shape {
    width: 24px;
    height: 24px;
    fill: none;
    stroke: currentcolor;
    stroke-width: 1.5;
  }

  .aspect-field__line {
    @include row(var(--space-2));
  }

  .aspect-field__hint {
    flex: none;
    color: var(--c-text-soft);
    font-size: var(--fs-xs);
  }

  :global(.aspect-field__input) {
    flex: 1;
    min-width: 0;
    height: var(--size-control);
  }
</style>
