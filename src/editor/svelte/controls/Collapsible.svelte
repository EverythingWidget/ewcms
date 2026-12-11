<script>
  import { untrack } from 'svelte';
  import { gsap } from 'gsap';
  import { OPEN } from '../../lib/grow.js';
  import { ui } from '../state/ui.svelte.js';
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

  let toggled = $state(null);
  const isOpen = $derived((key ? ui.sections[key] : toggled) ?? open);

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

  const BAR_CONTROLS =
    'a, button, input, select, textarea, label, [contenteditable], [role="switch"]';
  function barClick(e) {
    if (e.target.closest?.(BAR_CONTROLS)) return;
    toggle();
  }

  function cardClick(e) {
    if (isOpen || e.target.closest?.('.card__bar') || e.target.closest?.(BAR_CONTROLS)) return;
    toggle();
  }
</script>

{#snippet end()}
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
  :global(.collapsible > .card__bar),
  :global(.collapsible.is-toggle) {
    cursor: pointer;
  }

  :global(.app__body > .collapsible > .card__bar) {
    position: sticky;
    top: -16px;
    z-index: 1;
    margin-bottom: -8px;
    padding: var(--space-3) var(--space-2) var(--space-2);
  }

  .collapsible__caret {
    display: grid;
    place-items: center;
    width: 8px;
    height: 20px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--c-text-quiet);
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

  :global(.card__head:hover) ~ .collapsible__caret {
    color: var(--c-text-strong);
  }

  :global(.collapsible > .card__body) {
    display: grid;
    grid-template-rows: 1fr;
  }

  :global(.collapsible > .card__body[inert]) {
    grid-template-rows: 0fr;
  }
</style>
