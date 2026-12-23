<script>
  import Field from '../fields/Field.svelte';
  import EasePicker from './EasePicker.svelte';

  let {
    gsap,
    label,
    duration,
    ease,
    min = 0,
    max,
    step = 1,
    help,
    easeTitle,
    onduration,
    onease,
  } = $props();
</script>

<div class="field__pair">
  <Field
    bare
    type="number"
    label="{label}: duration"
    value={duration}
    {min}
    {max}
    {step}
    {help}
    helpButton={help ? false : undefined}
    onvalue={onduration}
  />
  <EasePicker {gsap} value={ease} compact title={easeTitle} onpick={onease} />
</div>
