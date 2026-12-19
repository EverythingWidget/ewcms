<script>
  import Field from '../fields/Field.svelte';
  import { setSectionDivider } from '../../overlay/layout-ops.js';
  import { DIVIDER_DEFAULTS, DIVIDER_SHAPES, dividerOf } from '../../../render/layout/divider.js';
  import DividerShapePicker from './DividerShapePicker.svelte';

  let { live, file, at, sections } = $props();

  const divider = $derived(dividerOf(sections[at]));
  const dividerPtr = (key) => `/sections/${at}/divider/${key}`;
  const setDivider = (patch, key) =>
    setSectionDivider(live.store, file, at, patch, key && `section:${file}#${at}/divider/${key}`);
  const rows = (value) => {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.max(1, n) : undefined;
  };
</script>

{#snippet shapePicker()}
  <DividerShapePicker
    labelledby="divider-shape"
    value={divider.shape}
    onpick={(shape) => setDivider({ shape })}
  />
{/snippet}

<div class="fields">
  <Field
    edit="{file}#{dividerPtr('shape')}"
    label="Divider"
    labelId="divider-shape"
    type="boolean"
    value={!!divider}
    unsaved={live.changed(file, dividerPtr('shape'))}
    onvalue={(on) => setDivider({ shape: on ? DIVIDER_SHAPES[0] : undefined })}
    children={divider ? shapePicker : undefined}
  >
    {#snippet tip()}<b>Section divider</b>: a shaped bottom edge. The section below shows through
      the shape, or what is behind the page when nothing follows.{/snippet}
  </Field>

  {#if divider}
    <Field
      edit="{file}#{dividerPtr('height')}"
      label="Height (rows)"
      type="number"
      min={1}
      step={1}
      value={divider.height}
      unsaved={live.changed(file, dividerPtr('height'))}
      onvalue={(height) => setDivider({ height: rows(height) }, 'height')}
    >
      {#snippet tip()}<b>Height</b>: how many rows the section grows below its content for the
        shape. {DIVIDER_DEFAULTS.height} when left out.{/snippet}
    </Field>

    {#if divider.shape !== 'corners'}
      <Field
        edit="{file}#{dividerPtr('repeats')}"
        label="Repeats"
        type="number"
        min={1}
        step={1}
        value={divider.repeats}
        unsaved={live.changed(file, dividerPtr('repeats'))}
        onvalue={(repeats) => setDivider({ repeats: rows(repeats) }, 'repeats')}
      >
        {#snippet tip()}<b>Repeats</b>: how many times the shape repeats across the section on a
          desktop. A phone shows half, rounded, at least once. {DIVIDER_DEFAULTS.repeats} when left
          out.{/snippet}
      </Field>
    {/if}
  {/if}
</div>
