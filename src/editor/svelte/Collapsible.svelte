<!--
  A Card that opens and closes: Card.svelte's titled box, plus a caret, `key` to remember
  open / closed in ui.sections (also kept across a refresh, persist.js), and a GSAP grow
  (OPEN: --dur-base, power2.out). Used by the Content, Motion and Settings tabs and the
  Animations library. A page's section is SectionCard.svelte, built on Card (it never
  collapses). Closed, the body is clipped and inert (it stays in the DOM, so a field picked
  in the preview can be found and its section opened). Opening and closing animate the body's
  grid row, 0fr to 1fr; none with prefers-reduced-motion.

    title     the bar title (small caps)
    name      optional: what it is, on a second line in the accent color
              (Motion: "Section 2" / "Work")
    key       remembers open/closed in ui.sections, e.g. "site-settings:site"; without it the
              section just starts as `open`
    open      open when nothing is remembered yet (default true)
    id        data-section, to find the section (e.g. scroll to it)
    off       dimmed: the section is turned off
    unsaved   unsaved changes in it: the yellow dot after the title (its room always kept: no
              layout shift)
    class     extra class on the section
    bar       snippet: controls at the right of the bar (count, buttons, a switch), each 20px tall
              (24px for a file button). A panel's own sections keep their bar on top while
              scrolling through them (sticky).
    children  the section body
    foot      optional: more body under the bar or body
    stack     the bar in two rows: the title alone on the first (it wraps in full), the `bar`
              snippet's controls on a second, from the left edge
-->
<script>
  import { untrack } from 'svelte';
  import { gsap } from 'gsap';
  import { OPEN } from '../lib/grow.js';
  import { ui } from './ui.svelte.js';
  import Card from './Card.svelte';

  let {
    title,
    name = '',
    key = '',
    open = true,
    id = null,
    off = false,
    unsaved = false,
    class: cls = '',
    bar,
    children,
    foot,
    stack = false,
  } = $props();

  let toggled = $state(null); // open/closed of a section without a key
  const isOpen = $derived((key ? ui.sections[key] : toggled) ?? open);

  // The body is a one-row grid: 1fr open, 0fr closed (CSS, by its inert); its inner element
  // (min-height: 0, overflow: hidden) is clipped to that row. It stays rendered, inert while
  // closed. Opening and closing tween grid-template-rows between them, then hand back to CSS.
  let body = $state();
  let first = true;
  $effect(() => {
    const opening = isOpen;
    untrack(() => {
      if (first) first = false;
      else slide(opening);
    });
  });
  function slide(opening) {
    gsap.killTweensOf(body);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    gsap.fromTo(
      body,
      { gridTemplateRows: opening ? '0fr' : '1fr' },
      {
        gridTemplateRows: opening ? '1fr' : '0fr',
        ...OPEN,
        onComplete: () => gsap.set(body, { clearProps: 'gridTemplateRows' }),
      },
    );
  }

  function toggle() {
    if (key) ui.sections[key] = !isOpen;
    else toggled = !isOpen;
  }

  // the whole bar opens and closes it (its padding and the card's top edge too, not just the
  // title and caret): a pointer shortcut, the title is the keyboard's; the bar's own controls
  // (the `bar` snippet: a count's link, buttons, a switch) act alone
  const BAR_CONTROLS =
    'a, button, input, select, textarea, label, [contenteditable], [role="switch"]';
  function barClick(e) {
    if (e.target.closest?.(BAR_CONTROLS)) return;
    toggle();
  }

  // closed: a click on the card itself (its leftover bottom padding around the bar) opens it;
  // open, only the bar toggles. A click on the bar is the bar's (don't toggle twice).
  function cardClick(e) {
    if (isOpen || e.target.closest?.('.card__bar') || e.target.closest?.(BAR_CONTROLS)) return;
    toggle();
  }
</script>

{#snippet end()}
  <!-- the caret at the bar's right end: a pointer target (the title is the keyboard's) -->
  <button
    type="button"
    class={['collapsible__caret', isOpen && 'is-open']}
    tabindex="-1"
    aria-hidden="true"
    onclick={toggle}><i class="fa-solid fa-chevron-right"></i></button
  >
{/snippet}

<Card
  {title}
  {name}
  {id}
  {off}
  {unsaved}
  class={['collapsible', !isOpen && 'is-toggle', cls]}
  {bar}
  {foot}
  {stack}
  {toggle}
  expanded={isOpen}
  inert={!isOpen}
  bind:body
  onbar={barClick}
  {end}
  onclick={cardClick}
>
  {@render children?.()}
</Card>

<style lang="scss">
  // a click anywhere on the bar, or on the closed card's leftover padding, opens and closes it
  :global(.collapsible > .card__bar),
  :global(.collapsible.is-toggle) {
    cursor: pointer;
  }

  // a panel's own sections (not nested ones): the bar stays on top of the scroll area while
  // its section scrolls by, on the panel's color so the fields pass under it
  :global(.ed-body > .collapsible > .card__bar) {
    position: sticky;
    top: -16px; // its title 4px under the scroll area's top edge, over its padding (as before)
    z-index: 1;
    margin-bottom: -8px;
    padding: var(--space-3) var(--space-2) var(--space-2);
  }

  // the caret: the bar's last item, an 8px column at its right end (the bar's 8px inset: the
  // fields' right edge); right closed, down open
  .collapsible__caret {
    display: grid;
    place-items: center;
    width: 8px;
    height: 20px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--c-text-muted);
    font-size: var(--fs-xs);
    cursor: pointer;

    > i {
      transition: rotate var(--dur-fast);
    }

    &.is-open > i {
      rotate: 90deg;
    }

    &:hover {
      color: var(--c-text-strong);
    }
  }

  // the title button's hover also lights the caret (they are siblings in the bar)
  :global(.card__head:hover) ~ .collapsible__caret {
    color: var(--c-text-strong);
  }

  // the body's row: open 1fr, closed (inert) 0fr; the bar's gap is the inner's padding, so
  // it closes with it
  :global(.collapsible > .card__body) {
    display: grid;
    grid-template-rows: 1fr;
  }

  :global(.collapsible > .card__body[inert]) {
    grid-template-rows: 0fr;
  }
</style>
