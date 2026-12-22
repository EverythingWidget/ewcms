<!-- mock: the kit itself: the panel with real section cards, the card's states, a delete confirm, and a dialog -->
<script>
  import { Compare, Variant, Panel, SectionCard, Dialog, sampleLive } from './index.js';
  import Hint from '../../src/editor/svelte/controls/Hint.svelte';
  const live = sampleLive('full');
</script>

<Compare
  title="Mock kit"
  note="Panel, SectionCard (as built: the real SectionCard.svelte), Dialog on sampleLive('full')"
  cols={3}
>
  <Variant label="Panel" note="Toolbar, a page open in Pages (head, tabs), body, footer">
    <Panel height="760px" changes={2}>
      <SectionCard {live} at={0} />
      <SectionCard {live} at={1} changed hover open hoverWidget={0} />
      <SectionCard {live} at={3} />
    </Panel>
  </Variant>
  <Variant label="SectionCard" note="At rest, selected, open, and red with its delete confirm">
    <SectionCard {live} at={2} />
    <SectionCard {live} at={1} selected />
    <SectionCard {live} at={3} open />
    <SectionCard {live} at={1} red />
  </Variant>
  <Variant label="Dialog" note="ExplorerHead and .dialog__box">
    <Dialog
      title="Add widget to Work"
      icon="fa-plus"
      crumbs={[{ label: 'after its last widget' }]}
      width="384px"
      height="240px"
    >
      <Hint>The body.</Hint>
      {#snippet foot()}<Hint flush>A hint</Hint>{/snippet}
    </Dialog>
  </Variant>
</Compare>
