<script>
  import { tick } from 'svelte';
  import ScrollBackdropCard from './ScrollBackdropCard.svelte';
  import EntranceCard from './EntranceCard.svelte';
  import { ui } from './ui.svelte.js';

  let { live, actions, file } = $props();

  async function openEntranceSettings() {
    ui.sections['animations:entrance'] = true;
    actions.setPanel('animations');
    await tick();
    document
      .querySelector('[data-section="page-entrance"]')
      ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
</script>

<ScrollBackdropCard {live} {file} />
<EntranceCard {live} onsettings={openEntranceSettings} />
