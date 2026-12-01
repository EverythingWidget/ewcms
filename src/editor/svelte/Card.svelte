<!--
  A titled box that never closes: a title bar, an optional `bar` snippet for controls, a body,
  and an optional `foot`. Used as the chrome for Collapsible (a Card that opens and closes) and
  for a page's section (SectionCard.svelte). Click-select and double-click-enter are card-level
  jobs (a section you pick and open settings for); Collapsible does not use them.

    title     the bar title (small caps; a section card turns that off)
    name      optional: what it is, on a second line in the accent color
    id        data-section, to find the section (e.g. scroll to it)
    off       dimmed: the title muted; without data-card the body is dimmed too
    unsaved   unsaved changes in it: the yellow dot after the title (its room always kept:
              no layout shift)
    class     extra class on the section
    bar       snippet: controls at the right of the bar (count, buttons, a switch), each 20px tall
    children  the body
    foot      optional: more body under the inner (a page section's widgets)
    stack     the bar in two rows: the title alone on the first (it wraps in full), the `bar`
              snippet's controls on a second, from the left edge
    danger    the card's border red (a delete confirm over it)
    over      snippet: drawn over the whole card at its size (a confirm), inside its border
    selected  its border white 70% (the selected card); hovered 40% (editor.scss)
    onenter   optional: a double click on the card goes in (a page section's settings)
    onselect  optional: a click on the card selects it. data-card is set when either is passed.
              Neither a click nor a double click on its controls (buttons, switches, fields,
              links, a widget's row, a confirm) or while `danger`.
    toggle    optional: the title is a button that calls this (Collapsible's open/close)
    expanded  aria-expanded on that button
    inert     the body is inert (Collapsible: closed)
    body      bindable: the body element (Collapsible GSAP)
    onbar     click on the bar (Collapsible: toggle, ignoring the bar's own controls)
    end       snippet: after the bar controls (Collapsible's caret)
    onclick, ondblclick, onmousedown  forwarded when onenter/onselect are not used
-->
<script>
  let {
    title,
    name = '',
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
    toggle = null,
    expanded = false,
    inert = false,
    body = $bindable(),
    onbar = null,
    end,
    onclick = null,
    ondblclick = null,
    onmousedown = null,
  } = $props();

  const uid = $props.id();
  const isCard = $derived(!!(onenter || onselect));

  // a card (onenter / onselect): a click selects it, a double click goes in; not on its controls
  const CONTROLS =
    'a, button, input, select, textarea, label, [contenteditable], [data-row], [role="group"], [role="alertdialog"]';
  const free = (e) => isCard && !danger && !e.target.closest?.(CONTROLS);
  const pick = (e) => free(e) && onselect?.(e);
  const enter = (e) => free(e) && onenter?.();
  // no word selected by a double click on the card (its fields still select)
  const noSelect = (e) => e.detail > 1 && free(e) && e.preventDefault();
</script>

<!-- a card's click and double click are pointer shortcuts: the keyboard has the section toolbar -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->

<section
  class={[
    'card',
    off && 'is-off',
    unsaved && 'is-unsaved',
    stack && 'card--stack',
    danger ? 'is-danger' : selected && 'is-selected',
    cls,
  ]}
  data-section={id}
  aria-labelledby="{uid}-head"
  data-card={isCard ? '' : undefined}
  onclick={isCard ? pick : onclick}
  ondblclick={isCard ? enter : ondblclick}
  onmousedown={isCard ? noSelect : onmousedown}
>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="card__bar" onclick={onbar}>
    {#if toggle}
      <button
        type="button"
        id="{uid}-head"
        class="card__head"
        aria-expanded={expanded}
        aria-controls="{uid}-body"
        onclick={toggle}
      >
        <span class="card__title">{title}</span>
        {#if name}<strong>{name}</strong>{/if}
      </button>
    {:else}
      <span id="{uid}-head" class="card__head">
        <span class="card__title">{title}</span>
        {#if name}<strong>{name}</strong>{/if}
      </span>
    {/if}
    {@render bar?.()}
    {@render end?.()}
  </div>
  <div class="card__body" id="{uid}-body" {inert} bind:this={body}>
    <div class="card__clip">
      <div class="card__inner">
        {@render children?.()}
      </div>
      {#if foot}<div class="card__foot">{@render foot()}</div>{/if}
    </div>
  </div>
  {@render over?.()}
</section>

<style lang="scss">
  @use '../styles/mixins' as *;

  .card {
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

  // the title, then on the right whatever the `bar` snippet adds; every item is 20px tall
  // (a toggle with a name has a second 20px line)
  .card__bar {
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
  }

  // the title, with the name under it (a button when Collapsible passes `toggle`)
  .card__head {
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
    cursor: default;

    // the name under the title, like .grp__title strong
    strong {
      font-weight: 400;
      color: var(--c-brand);
    }
  }

  button.card__head {
    cursor: pointer;

    &:hover {
      color: var(--c-text-strong);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  // two rows: the title alone (wraps), then the controls from the left
  .card--stack > .card__bar {
    flex-wrap: wrap;
    row-gap: var(--space-2);

    > .card__head {
      flex: 1 0 100%;
    }
  }

  .card__clip {
    min-height: 0;
    overflow: hidden;
  }

  // its parts a column with gaps (not margins on them: a part keeps its own margins)
  .card__inner {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-2) 0;
  }

  .card__foot {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin-top: var(--space-4);
    padding: var(--space-3) var(--space-2) 0;
  }

  // no body (a list card: its widgets only): the foot right under the bar
  .card__inner:empty {
    display: none;
  }

  .card__inner:empty + .card__foot {
    margin-top: 0;
  }

  // unsaved: the yellow dot right after the title, its room always kept (hidden while saved),
  // so the title never moves
  .card__title::after {
    @include unsaved-dot;
    content: '';
    display: inline-block;
    margin: 0 0 1px var(--space-2);
    vertical-align: middle;
    visibility: hidden;
  }

  .card.is-unsaved > .card__bar .card__title::after {
    visibility: visible;
  }

  .card.is-off {
    .card__head {
      color: var(--c-text-muted);
    }

    &:not([data-card]) .card__body {
      opacity: var(--o-dim);
    }
  }
</style>
