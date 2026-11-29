<!--
  Animations, the Page entrance section under a "Page fade" heading: the page fade (animations.json transitions.page leave / enter).
  The old page fades out, the new one fades in. That is the whole page change when a
  page's curtain is Off; with a curtain it plays behind it (the old page leaves under the
  panel, the new one comes in as the panel lifts). Same fields as the curtain's Advanced.
-->
<script>
  import EasePicker from './EasePicker.svelte';
  import Field from './Field.svelte';
  import { ANIMATIONS } from '../../render/files.js';
  import Hint from './Hint.svelte';

  // live: reactive store (live.svelte.js); gsap: the preview's, for the ease curves.
  let { live, gsap } = $props();

  const ROWS = [
    ['leave', 'Fade out old page (s)'],
    ['enter', 'Fade in new page (s)'],
  ];
  const MAX = 5; // seconds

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

<h3 class="pane__head">Page fade</h3>
<Hint>
  The old page fades out, the new one fades in: the whole page change when a page's curtain is Off,
  behind the curtain otherwise. Duration and ease.
</Hint>
{#each ROWS as [step, label] (step)}
  <Field {label} unsaved={changed(step)}>
    <div class="tf__pair">
      <Field
        bare
        type="number"
        label="{label}: duration"
        min={0}
        max={MAX}
        step={0.05}
        value={get(step, 'duration')}
        onvalue={(v) => set(step, 'duration', v)}
      />
      <EasePicker {gsap} value={get(step, 'ease')} compact onpick={(v) => set(step, 'ease', v)} />
    </div>
  </Field>
{/each}
