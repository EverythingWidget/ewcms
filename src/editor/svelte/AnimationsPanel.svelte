<script>
  import Collapsible from './Collapsible.svelte';
  import AreaHead from './AreaHead.svelte';
  import EntranceCurtain from './EntranceCurtain.svelte';
  import EntranceFade from './EntranceFade.svelte';
  import MotionSettings from './MotionSettings.svelte';
  import { ui } from './ui.svelte.js';
  import Hint from './Hint.svelte';

  let { live, bridge, actions } = $props();

  const gsap = $derived.by(() => {
    ui.previewVersion;
    return bridge.api?.gsap;
  });
</script>

<section class="ed-body" aria-label="Animations">
  <AreaHead id="animations" {actions} />
  <MotionSettings {live} {bridge} {gsap} />
  {#if gsap}
    <Collapsible
      class="entrance"
      key="animations:entrance"
      id="page-entrance"
      title="Page entrance"
    >
      <EntranceCurtain {live} {bridge} {gsap} />
      <EntranceFade {live} {gsap} />
    </Collapsible>
  {:else}
    <Hint>Waiting for the preview…</Hint>
  {/if}
</section>
