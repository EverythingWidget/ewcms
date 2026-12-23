<script>
  import Input from '../controls/Input.svelte';
  import { showValue } from '../../lib/show-value.js';
  import { atLimit, stepNumber } from '../../lib/number-step.js';

  let {
    id,
    label,
    own,
    placeholder = '',
    min = undefined,
    max = undefined,
    step = 1,
    unit = '',
    bare = false,
    disabled = false,
    invalid = false,
    describedBy,
    onfocus,
    oninput,
    commitDone,
    onstep,
  } = $props();

  let inputEl = $state(null);
  const show = (value) => showValue(String(value ?? ''));
  const atMin = $derived(atLimit({ value: own, placeholder, min, max, dir: -1 }));
  const atMax = $derived(atLimit({ value: own, placeholder, min, max, dir: 1 }));
  function stepBy(dir) {
    const next = stepNumber({ value: own, placeholder, min, max, step, dir });
    if (next === null) return;
    if (inputEl) inputEl.value = String(next);
    onstep(next);
  }
</script>

<span class={['number-field', invalid && 'is-invalid']}>
  <Input
    {id}
    class="number-field__input"
    type="number"
    aria-label={bare ? label : undefined}
    aria-describedby={describedBy}
    spellcheck={false}
    {min}
    {max}
    {step}
    {placeholder}
    {disabled}
    bind:element={inputEl}
    attach={[show(own)]}
    {onfocus}
    onblur={(e) => {
      commitDone();
      const text = String(own ?? '');
      if (e.currentTarget.value !== text && !e.currentTarget.validity?.badInput)
        e.currentTarget.value = text;
    }}
    {oninput}
  />
  {#if unit}<span class="number-field__unit">{unit}</span>{/if}
  <span class="number-field__steps" role="group" aria-label="Change {label}">
    <button
      type="button"
      class="number-field__step"
      aria-label="Decrease {label}"
      title="Decrease"
      tabindex="-1"
      disabled={disabled || atMin}
      onmousedown={(e) => e.preventDefault()}
      onclick={() => stepBy(-1)}
      ><i class="fa-solid fa-minus" aria-hidden="true"></i></button
    ><button
      type="button"
      class="number-field__step"
      aria-label="Increase {label}"
      title="Increase"
      tabindex="-1"
      disabled={disabled || atMax}
      onmousedown={(e) => e.preventDefault()}
      onclick={() => stepBy(1)}><i class="fa-solid fa-plus" aria-hidden="true"></i></button
    >
  </span>
</span>
