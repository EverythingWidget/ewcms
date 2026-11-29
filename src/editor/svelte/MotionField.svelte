<!--
  One field of an animation: a thin caller of Field (the one label + control). Kinds map onto
  Field types, or Field's children for a segmented row, an ease, or a duration + ease pair.
  Fields:
    number   Field type=number (unit, − / +, min / max / step)
    pair     Field number + a compact EasePicker, one row (1fr 2fr)
    text     Field type=text, with suggestions
    segment  a SegmentedControl in the Field
    ease     an EasePicker in the Field
    def      a field from motion.js
    value    its value, an array of two for a pair
    view     Field's view: 'edit' | 'read' | 'inherit' | 'dim'
    onvalue  (path, value) on an edit
    actions  snippet for the end of the label row
    reset    Field's reset (16px always reserved when passed)
    unsaved  the yellow dot after the label
-->
<script>
  import Field from './Field.svelte';
  import EasePicker from './EasePicker.svelte';
  import { formatValue } from './motion.js';
  import SegmentedControl from './SegmentedControl.svelte';

  let { def, value, gsap, view = 'edit', onvalue, actions, reset, unsaved = false } = $props();
</script>

{#if def.kind === 'number'}
  <Field
    class="mf"
    label={def.label}
    type="number"
    {view}
    {value}
    unit={def.unit}
    min={def.min ?? 0}
    max={def.max}
    step={def.step ?? 1}
    {unsaved}
    {reset}
    readValue={formatValue(def, value)}
    onvalue={(v) => onvalue(def.path, v)}
    {actions}
  />
{:else if def.kind === 'pair'}
  <Field
    class="mf"
    label={def.label}
    {view}
    {unsaved}
    {reset}
    readValue={formatValue(def, value)}
    {actions}
  >
    <div class="tf__pair">
      <Field
        bare
        type="number"
        label="{def.label}: duration"
        value={value[0]}
        min={def.min ?? 0}
        max={def.max}
        step={def.step ?? 1}
        onvalue={(v) => onvalue(def.paths[0], v)}
      />
      <EasePicker
        {gsap}
        value={value[1] ?? 'none'}
        compact
        onpick={(v) => onvalue(def.paths[1], v)}
      />
    </div>
  </Field>
{:else if def.kind === 'text'}
  <Field
    class="mf"
    label={def.label}
    type="text"
    {view}
    {value}
    suggestions={def.suggestions || []}
    {unsaved}
    {reset}
    readValue={formatValue(def, value)}
    onvalue={(v) => onvalue(def.path, v)}
    {actions}
  />
{:else if def.kind === 'segment'}
  <Field
    class="mf"
    label={def.label}
    {view}
    {unsaved}
    {reset}
    readValue={formatValue(def, value)}
    {actions}
  >
    <SegmentedControl
      label={def.label}
      options={def.options.map(([v, text]) => ({ value: JSON.stringify(v), text }))}
      value={JSON.stringify(value ?? def.options[0][0])}
      onchange={(v) => onvalue(def.path, JSON.parse(v))}
    />
  </Field>
{:else if def.kind === 'ease'}
  <Field
    class="mf"
    label={def.label}
    {view}
    {unsaved}
    {reset}
    readValue={formatValue(def, value)}
    {actions}
  >
    <EasePicker {gsap} value={value ?? 'none'} onpick={(v) => onvalue(def.path, v)} />
  </Field>
{/if}
