<!--
  A collapsible panel block: a bar (a toggle button with the title, the `bar` snippet's
  controls, then the caret at its right end) and the body, clipped and inert while closed (it stays in the DOM, so a field picked
  in the preview can be found and its section opened). Used by the Content, Motion and Settings
  tabs and the Animations library (with onenter, an always open card a click selects and a
  double click goes into: the page's section cards; their tools are SectionToolbar.svelte's). .collapsible is a flex column: bar, body (.collapsible__body > .collapsible__clip > .collapsible__inner).

    title     the bar title (small caps)
    name      optional: what it is, on a second line in the accent color
              (Motion: "Section 2" / "Work")
    key       remembers open/closed in ui.sections (also kept across a refresh, persist.js),
              e.g. "site-settings:site"; without it the section just starts as `open`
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
    foot      optional: more body under the bar or body (a page section's widgets)
    stack     the bar in two rows: the title alone on the first (it wraps in full), the `bar`
              snippet's controls on a second, from the left edge
    danger    the card's border red (a delete confirm over it)
    over      snippet: drawn over the whole card at its size (a confirm), inside its border
    onenter   optional: the card doesn't collapse (always open, no caret, `key` and `open`
              unused; the title plain text, not a button) and goes into it (a page section's
              settings): a double click on the card (the keyboard and the pen: SectionToolbar.svelte).
              Such a card (data-card) dims only its title
              while `off`: its body's parts dim themselves (SectionCard.svelte)
    onselect  optional, with onenter: a click on the card selects it
    selected  its border white 70% (the selected card); hovered 40% (editor.scss)
              Neither a click nor a double click on its controls (buttons, switches, fields,
              links, a widget's row, a confirm) or while `danger`
  Opening and closing animate the body's grid row, 0fr to 1fr (GSAP, --dur-base, power2.out): closed
  it is clipped away, still rendered but inert; none with prefers-reduced-motion.
-->
<script>
  import { untrack } from 'svelte';
  import { gsap } from 'gsap';
  import { OPEN } from '../lib/grow.js';
  import { ui } from './ui.svelte.js';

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
    danger = false,
    over,
    onenter = null,
    onselect = null,
    selected = false,
  } = $props();

  const uid = $props.id();
  let toggled = $state(null); // open/closed of a section without a key
  const isOpen = $derived(!!onenter || ((key ? ui.sections[key] : toggled) ?? open));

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
    if (onenter || e.target.closest?.(BAR_CONTROLS)) return;
    toggle();
  }

  // closed: a click on the card itself (its leftover bottom padding around the bar) opens it;
  // open, only the bar toggles. A click on the bar is the bar's (don't toggle twice).
  function cardClick(e) {
    if (isOpen || e.target.closest?.('.collapsible__bar') || e.target.closest?.(BAR_CONTROLS))
      return;
    toggle();
  }

  // a card (onenter): a click selects it, a double click goes in; not on its controls
  const CONTROLS =
    'a, button, input, select, textarea, label, [contenteditable], [data-row], [role="group"], [role="alertdialog"]';
  const free = (e) => !!onenter && !danger && !e.target.closest?.(CONTROLS);
  const pick = (e) => free(e) && onselect?.(e);
  const enter = (e) => free(e) && onenter();
  // no word selected by a double click on the card (its fields still select)
  const noSelect = (e) => e.detail > 1 && free(e) && e.preventDefault();
</script>

{#snippet head()}
  <span class="collapsible__title">{title}</span>
  {#if name}<strong>{name}</strong>{/if}
{/snippet}

<!-- a card's click and double click are pointer shortcuts: the keyboard has the section toolbar -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->

<section
  class={[
    'collapsible',
    off && 'is-off',
    unsaved && 'is-unsaved',
    stack && 'collapsible--stack',
    danger ? 'is-danger' : selected && 'is-selected',
    !onenter && !isOpen && 'is-toggle',
    cls,
  ]}
  data-section={id}
  aria-labelledby="{uid}-head"
  data-card={onenter ? '' : undefined}
  onclick={onenter ? pick : cardClick}
  ondblclick={onenter && enter}
  onmousedown={onenter && noSelect}
>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class={['collapsible__bar', !onenter && 'is-toggle']} onclick={barClick}>
    {#if onenter}
      <span id="{uid}-head" class="collapsible__toggle collapsible__toggle--card"
        >{@render head()}</span
      >
    {:else}
      <button
        type="button"
        id="{uid}-head"
        class="collapsible__toggle"
        aria-expanded={isOpen}
        aria-controls="{uid}-body"
        onclick={toggle}
      >
        {@render head()}
      </button>
    {/if}
    {@render bar?.()}
    {#if !onenter}
      <!-- the caret at the bar's right end: a pointer target (the title is the keyboard's) -->
      <button
        type="button"
        class={['collapsible__caret', isOpen && 'is-open']}
        tabindex="-1"
        aria-hidden="true"
        onclick={toggle}><i class="fa-solid fa-chevron-right"></i></button
      >
    {/if}
  </div>
  <div class="collapsible__body" id="{uid}-body" inert={!isOpen} bind:this={body}>
    <div class="collapsible__clip">
      <div class="collapsible__inner">
        {@render children?.()}
      </div>
      {#if foot}<div class="collapsible__foot">{@render foot()}</div>{/if}
    </div>
  </div>
  {@render over?.()}
</section>

<style lang="scss">
  @use '../styles/mixins' as *;

  .collapsible {
    display: flex;
    flex-direction: column;
    // the top: the bar's (all of the header a click target); the sides: the bar's and the
    // inner's (a foot's line is edge to edge)
    padding: 0 0 var(--space-3);
    position: relative;
    border: 1px solid transparent;
    @include surface(var(--c-card), $quiet: 45%);
    background: var(--c-card);
    border-radius: var(--radius-lg);

    // its own 1px border, red: no size change
    &.is-danger {
      border-color: var(--c-danger);
    }

    // the bar's fill would otherwise paint over the rounded corners and this 1px ring
    // (selected / hover / danger). On top of the sticky bar; clicks pass through.
    // overflow: hidden is off: it would clip focus rings, a lifted widget row, and break sticky.
    &::after {
      content: '';
      position: absolute;
      inset: -1px;
      z-index: 2;
      pointer-events: none;
      border: 1px solid transparent;
      border-color: inherit;
      border-radius: inherit;
    }
  }

  // the toggle, then on the right whatever the `bar` snippet adds; every item is 20px tall
  // (a toggle with a name has a second 20px line)
  .collapsible__bar {
    display: flex;
    padding: var(--space-3) var(--space-2) 0;
    align-items: flex-start;
    gap: var(--space-1);
    font-size: var(--fs-base);
    line-height: 20px;
    font-weight: 500;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--c-text-dim);
    background: inherit;
    // inside the card's top corners so the fill doesn't square over the ring
    border-start-start-radius: var(--radius-lg);
    border-start-end-radius: var(--radius-lg);

    > :global(*) {
      flex: none;
    }

    // a click anywhere on it opens and closes it
    &.is-toggle {
      cursor: pointer;
    }
  }

  // closed: the whole card (the padding below the bar too)
  .collapsible.is-toggle {
    cursor: pointer;
  }

  // a panel's own sections (not nested ones): the bar stays on top of the scroll area while
  // its section scrolls by, on the panel's color so the fields pass under it
  :global(.ed-body) > .collapsible > .collapsible__bar {
    position: sticky;
    top: -16px; // its title 4px under the scroll area's top edge, over its padding (as before)
    z-index: 1;
  }

  // (not a card's: its bar is its own, 48px, SectionCard.svelte)
  :global(.ed-body) > .collapsible:not([data-card]) > .collapsible__bar {
    margin-bottom: -8px;
    padding: var(--space-3) var(--space-2) var(--space-2);
  }

  // the title, with the name under it
  .collapsible__toggle {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    font: inherit;
    letter-spacing: inherit;
    text-transform: inherit;
    text-align: left;
    color: inherit;
    cursor: pointer;

    &:hover {
      color: var(--c-text-strong);
    }

    &:focus-visible {
      @include focus-ring;
    }

    // a card's title: plain text (no caret, not a button), its colour never changes
    &.collapsible__toggle--card {
      cursor: default;

      &:hover {
        color: inherit;
      }
    }

    // the name under the title, like .grp__title strong
    strong {
      font-weight: 400;
      color: var(--c-brand);
    }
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

    .collapsible__toggle:hover ~ &,
    &:hover {
      color: var(--c-text-strong);
    }
  }

  // the body's row: open 1fr, closed (inert) 0fr; the bar's gap is the inner's padding, so
  // it closes with it
  .collapsible__body {
    display: grid;
    grid-template-rows: 1fr;

    &[inert] {
      grid-template-rows: 0fr;
    }
  }

  .collapsible__clip {
    min-height: 0;
    overflow: hidden;
  }

  // its parts a column with gaps (not margins on them: a part keeps its own margins)
  .collapsible__inner {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-2) 0;
  }

  .collapsible__foot {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin-top: var(--space-4);
    padding: var(--space-3) var(--space-2) 0;
  }

  // no body (a list card: its widgets only): the foot right under the bar
  .collapsible__inner:empty {
    display: none;
  }

  .collapsible__inner:empty + .collapsible__foot {
    margin-top: 0;
  }

  // two rows: the title alone (wraps), then the controls from the left
  .collapsible--stack > .collapsible__bar {
    flex-wrap: wrap;
    row-gap: var(--space-2);

    > .collapsible__toggle {
      flex: 1 0 100%;
    }
  }

  // a card's pen after the title, on its row (the pen's room taken off)
  .collapsible--stack > .collapsible__bar > .collapsible__toggle--card {
    flex-basis: calc(100% - 24px - var(--space-1));
  }

  // unsaved: the yellow dot right after the title, its room always kept (hidden while saved),
  // so the title never moves
  .collapsible__title::after {
    @include unsaved-dot;
    content: '';
    display: inline-block;
    margin: 0 0 1px var(--space-2);
    vertical-align: middle;
    visibility: hidden;
  }

  .collapsible.is-unsaved > .collapsible__bar .collapsible__title::after {
    visibility: visible;
  }

  .collapsible.is-off {
    .collapsible__toggle {
      color: var(--c-text-muted);
    }

    &:not([data-card]) .collapsible__body {
      opacity: var(--o-dim);
    }
  }
</style>
