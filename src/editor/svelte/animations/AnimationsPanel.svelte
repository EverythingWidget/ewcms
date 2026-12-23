<script>
  import BusyIndicator from '../shell/BusyIndicator.svelte';
  import Collapsible from '../controls/Collapsible.svelte';
  import AreaHead from '../shell/AreaHead.svelte';
  import EntranceCurtain from './EntranceCurtain.svelte';
  import EntranceFade from './EntranceFade.svelte';
  import MotionSettings from './MotionSettings.svelte';
  import Field from '../fields/Field.svelte';
  import SegmentedControl from '../controls/SegmentedControl.svelte';
  import { ANIMATIONS } from '../../../render/content/files.js';
  import { PAGE_MODES, pageMode } from '../../../client/anim/curtain.js';
  import { ui } from '../state/ui.svelte.js';

  let { live, bridge, actions } = $props();

  const gsap = $derived.by(() => {
    ui.previewVersion;
    return bridge.api?.gsap;
  });

  const PAGE = '/transitions/page';
  const LABELS = { none: 'None', fade: 'Fade', curtain: 'Curtain' };
  const mode = $derived(pageMode(live.get(ANIMATIONS, PAGE)));
  const setMode = (m) =>
    live.store.set(ANIMATIONS, `${PAGE}/mode`, m, { key: 'entrance:mode', source: 'panel' });
</script>

<section class="app__body" aria-label="Animations">
  <AreaHead id="animations" {actions} />
  <MotionSettings {live} {bridge} {gsap} />
  {#if gsap}
    <Collapsible
      class="entrance-curtain"
      key="animations:entrance"
      id="page-entrance"
      title="Page entrance"
    >
      <Field label="Page entrance" wrap>
        <SegmentedControl
          label="Page entrance"
          options={PAGE_MODES.map((m) => ({ value: m, text: LABELS[m] }))}
          value={mode}
          onchange={setMode}
        />
      </Field>
      {#if mode === 'curtain'}
        <EntranceCurtain {live} {bridge} {gsap} />
      {:else if mode === 'fade'}
        <EntranceFade {live} {gsap} />
      {/if}
    </Collapsible>
  {:else}
    <BusyIndicator />
  {/if}
</section>
