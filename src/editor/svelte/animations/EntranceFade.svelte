<script>
  import EasePicker from './EasePicker.svelte';
  import Field from '../fields/Field.svelte';
  import { ANIMATIONS } from '../../../render/files.js';
  import InfoHelp from '../controls/InfoHelp.svelte';
  import { helpId } from '../../lib/help-texts.js';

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

<h3 class="pane__head">Page fade <InfoHelp label="About Page fade" help="pageFade" describedby={helpId('pageFade')} /></h3>
{#each ROWS as [step, label] (step)}
  <Field {label} unsaved={changed(step)}>
    <div class="field__pair">
      <Field
        bare
        type="number"
        label="{label}: duration"
        min={0}
        max={MAX}
        step={0.05}
        value={get(step, 'duration')}
        describedby={helpId('pageFade')}
        onvalue={(v) => set(step, 'duration', v)}
      />
      <EasePicker {gsap} value={get(step, 'ease')} compact onpick={(v) => set(step, 'ease', v)} />
    </div>
  </Field>
{/each}
