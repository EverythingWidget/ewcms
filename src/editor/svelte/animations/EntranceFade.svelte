<script>
  import DurationEaseField from './DurationEaseField.svelte';
  import Field from '../fields/Field.svelte';
  import { ANIMATIONS } from '../../../render/content/files.js';
  import InfoHelp from '../controls/InfoHelp.svelte';

  let { live, gsap } = $props();

  const ROWS = [
    ['leave', 'Fade out old page (s)'],
    ['enter', 'Fade in new page (s)'],
  ];
  const MAX = 5;

  const ptr = (step, key) => `/transitions/page/${step}/${key}`;
  const get = (step, key) => live.get(ANIMATIONS, ptr(step, key));
  const set = (step, key, value) =>
    live.store.set(ANIMATIONS, ptr(step, key), value, {
      key: `fade:${ptr(step, key)}`,
      source: 'panel',
    });
  const changed = (step) =>
    live.changed(ANIMATIONS, ptr(step, 'duration')) || live.changed(ANIMATIONS, ptr(step, 'ease'));
</script>

<h3 class="pane__head">Page fade <InfoHelp label="About Page fade" help="pageFade" /></h3>
{#each ROWS as [step, label] (step)}
  <Field {label} unsaved={changed(step)}>
    <DurationEaseField
      {gsap}
      {label}
      duration={get(step, 'duration')}
      ease={get(step, 'ease')}
      max={MAX}
      step={0.05}
      help="pageFade"
      onduration={(v) => set(step, 'duration', v)}
      onease={(v) => set(step, 'ease', v)}
    />
  </Field>
{/each}
