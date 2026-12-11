<!--
  A page section's card as the Content tab draws it: the real SectionCard.svelte on the sample
  live state (title row: title, unsaved dot, pen; count row: "Widgets ⌄", + Add widget,
  move up / down, ⋯ (Hide/Show, Duplicate, Delete); its widgets inside when open, WidgetRow.svelte each).
    live      sampleLive() (one per mock)       at       its index in the sample page
    selected  the selected card (white 70% border; its buttons 100%)
    hover     drawn hovered (white 40% border; its buttons 100%)
    open      its widgets open inside the card   hoverRow that widget row drawn hovered (0, 1, …)
    changed   the unsaved dot after the title (the real card's `unsaved`)
    red       its delete confirm (the real one: over the card, red border)
  Buttons rest at 30% (a hidden widget's eye-slash 100%, ⋯ while its menu is open), as built.
-->
<script>
  import RealCard from '../../src/editor/svelte/sections/SectionCard.svelte';
  import { FILE } from './sample.js';

  let {
    live,
    at = 0,
    selected = false,
    hover = false,
    open = false,
    hoverRow = -1,
    changed = false,
    red = false,
  } = $props();
  const sections = $derived(live.get(FILE, '/sections'));
  const last = $derived(at === sections.length - 1);
  // writable: the card's own Cancel / Delete clear it
  let deleting = $derived(red ? sections[at]?.id : '');

  // a widget row drawn hovered (its buttons 100%)
  const rowHover = (el) => {
    el.querySelectorAll('.widget-row__card')[hoverRow]?.classList.add('kit-hover');
  };
</script>

<div class={['kit-card', hover && 'kit-card--hover']} {@attach rowHover}>
  <RealCard
    {live}
    file={FILE}
    {at}
    {last}
    {selected}
    unsaved={changed}
    expanded={open}
    bind:deleting
    onselect={() => {}}
    onsection={() => {}}
    onopen={() => {}}
    onadd={() => {}}
  />
</div>

<style lang="scss">
  .kit-card {
    position: relative;
    display: flex;
    flex-direction: column;
  }

  // drawn hovered (editor.scss .card:hover; SectionCard.svelte's buttons on hover)
  .kit-card--hover > :global(.card:not(.is-selected, .is-danger)) {
    border-color: var(--c-line-hover);
  }

  .kit-card--hover :global(.card > .card__bar .button),
  .kit-card--hover :global(.card .line > *),
  .kit-card--hover :global(.card .line .button),
  .kit-card :global(.widget-row__card.kit-hover > .button) {
    opacity: 1;
  }
</style>
