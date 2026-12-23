<script>
  import Field from '../fields/Field.svelte';
  import EasePicker from './EasePicker.svelte';
  import DurationEaseField from './DurationEaseField.svelte';
  import { formatValue } from './motion.js';
  import SegmentedControl from '../controls/SegmentedControl.svelte';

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
    <DurationEaseField
      {gsap}
      label={def.label}
      duration={value[0]}
      ease={value[1] ?? 'none'}
      min={def.min ?? 0}
      max={def.max}
      step={def.step ?? 1}
      onduration={(v) => onvalue(def.paths[0], v)}
      onease={(v) => onvalue(def.paths[1], v)}
    />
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
