<script>
  import BusyIndicator from './BusyIndicator.svelte';
  import Collapsible from './Collapsible.svelte';
  import AreaHead from './AreaHead.svelte';
  import EntranceCurtain from './EntranceCurtain.svelte';
  import EntranceFade from './EntranceFade.svelte';
  import MotionSettings from './MotionSettings.svelte';
  import { ui } from './ui.svelte.js';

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
