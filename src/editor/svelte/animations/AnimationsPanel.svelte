<script>
  import BusyIndicator from '../shell/BusyIndicator.svelte';
  import Collapsible from '../controls/Collapsible.svelte';
  import AreaHead from '../shell/AreaHead.svelte';
  import EntranceCurtain from './EntranceCurtain.svelte';
  import EntranceFade from './EntranceFade.svelte';
  import MotionSettings from './MotionSettings.svelte';
  import { ui } from '../state/ui.svelte.js';

  let { live, bridge, actions } = $props();

  const gsap = $derived.by(() => {
    ui.previewVersion;
    return bridge.api?.gsap;
  });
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
      <EntranceCurtain {live} {bridge} {gsap} />
      <EntranceFade {live} {gsap} />
    </Collapsible>
  {:else}
    <BusyIndicator />
  {/if}
</section>
