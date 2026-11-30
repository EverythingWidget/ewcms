<!--
  The settings pop-up: ONE floating window over the preview for a widget's or a section's
  settings (WidgetPopup.svelte and SectionPopup.svelte only supply what is inside it). Only one
  is ever open (ui.widget / ui.section). It owns everything around the content:
    · its place (widget-popup.js: 12px left of the panel, level with the card, kept 12px inside
      the window, once dragged by its header that place kept for the session) and the drag,
    · the 48px header: [ icon  name …  Locate  × ] (Locate shows it in the preview, × or Esc
      closes it, an open menu inside closing first; the focus goes back to the card),
    · the line to its card (PopupConnector.svelte, drawn from the card's head row),
    · 380px wide (POP_W), scrolling vertically when tall, in the tone's colours.
  It is mounted only while its card is selected: the callers draw it for the one open pop-up
  (ContentPanel.svelte: a widget, ui.widget with ui.popup; a section, ui.section being the
  selected one, ui.selSection), so a deselected card's pop-up and line go with it.
    tone      'widget': the widgets' card colour with the accent ring and name; 'section': the
              section cards' grey (surface() in _mixins.scss gives the controls their colours)
    id        the card's id (the widget's or the section's): the connector, Locate and placement
    title     the name in the header; label: its dialog name ("<name> settings")
    icon      the Font Awesome icon name in the header; iconTitle: its tooltip
    bridge    the preview bridge (Locate)
    popup     createPopup() (its place and the dragged one)
    onclose   () => close it
    card      () => the card's element (placement level with it; the focus returns to it)
    focus     optional () => the element to take the focus back (default: the card)
    children  the content
-->
<script>
  import { tick } from 'svelte';
  import PopupConnector from './PopupConnector.svelte';
  import { locate } from '../reveal.js';
  import { clampPos } from '../widget-popup.js';

  let {
    tone,
    id,
    title,
    label = title,
    icon,
    iconTitle = '',
    bridge,
    popup,
    onclose,
    card,
    focus = undefined,
    children,
  } = $props();

  let el = $state();
  let pos = $state({ left: -9999, top: 0 });
  let dragging = $state(false);

  const win = () => ({ vw: innerWidth, vh: innerHeight, h: el?.offsetHeight || 0 });

  // placed on open and on a swap (the card's place, or the dragged one)
  $effect(() => {
    const now = id;
    tick().then(() => {
      if (now !== id) return;
      const panel = document.querySelector('.ed-panel')?.getBoundingClientRect();
      pos = popup.place({ panel, row: card()?.getBoundingClientRect(), ...win() });
    });
  });
  $effect(() => {
    const fit = () => (pos = clampPos(pos, win()));
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  });

  // dragged by its header (not its buttons)
  let from = null;
  function grab(e) {
    if (e.button !== 0 || e.target.closest('button')) return;
    e.preventDefault();
    from = { x: e.clientX - pos.left, y: e.clientY - pos.top };
    dragging = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (!from) return;
    pos = clampPos({ left: e.clientX - from.x, top: e.clientY - from.y }, win());
  }
  function drop() {
    if (!from) return;
    from = null;
    dragging = false;
    popup.drag(pos);
  }

  function close() {
    const back = (focus ?? card)();
    onclose();
    back?.focus?.();
  }
  // Esc: an open menu inside closes first (its own listener; the editor's Esc skips the
  // pop-up, keys.js), then the pop-up
  function onkeydown(e) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (el.querySelector('.wl__pop, [aria-expanded="true"]')) return;
    e.stopPropagation();
    close();
  }
  // (moved to the body: fixed over the preview whatever the panel's transforms)
  const portal = (node) => {
    document.body.append(node);
    return () => node.remove();
  };
</script>

<div
  class={['spop', `spop--${tone}`, dragging && 'is-dragging']}
  role="dialog"
  aria-label="{label} settings"
  tabindex="-1"
  style:left="{pos.left}px"
  style:top="{pos.top}px"
  bind:this={el}
  {onkeydown}
  {@attach portal}
>
  <header
    class="spop__head"
    role="presentation"
    onpointerdown={grab}
    onpointermove={move}
    onpointerup={drop}
    onpointercancel={drop}
  >
    <i class="fa-solid fa-{icon} spop__icon" title={iconTitle} aria-hidden="true"></i>
    <span class="spop__name">{title}</span>
    <button
      type="button"
      class="spop__btn"
      aria-label="Show it in the preview"
      title="Show in preview"
      onclick={() => locate(bridge, id)}><i class="fa-solid fa-location-crosshairs"></i></button
    >
    <button type="button" class="spop__btn" aria-label="Close" title="Close (Esc)" onclick={close}
      ><i class="fa-solid fa-xmark"></i></button
    >
  </header>
  <div class="spop__body">
    {@render children?.()}
  </div>
</div>
<PopupConnector kind={tone} {id} />

<style lang="scss">
  @use '../styles/mixins' as *;

  // borderless: a surface (its header a touch lighter; its controls' role colours:
  // _mixins.scss surface()), a soft ring and a deep shadow, over the preview
  .spop {
    position: fixed;
    z-index: var(--z-popup);
    display: flex;
    flex-direction: column;
    width: 380px;
    max-height: min(600px, calc(100vh - 24px));
    border-radius: var(--radius-lg);
    background: var(--surface);
    overflow: hidden;

    &:focus {
      outline: 0;
    }
  }

  // the widgets' card colour, its header a touch of the accent, quiet text at 45% (as the panel
  // and the section card); the name in the accent
  .spop--widget {
    @include surface(
      var(--c-widget-card),
      color-mix(in srgb, var(--c-widget-accent) 9%, var(--c-widget-card)),
      $quiet: 45%
    );
    box-shadow: var(--shadow-pop-widget);

    .spop__name {
      color: var(--c-widget-accent);
    }

    // its tabs and fields carry their own side spacing
    .spop__body {
      padding-bottom: var(--space-3);
    }
  }

  // the section cards' grey, its header a touch lighter
  .spop--section {
    @include surface(var(--c-card), color-mix(in srgb, var(--white) 9%, var(--c-card)));
    box-shadow: var(--shadow-pop-section);

    .spop__name {
      color: var(--c-text);
    }

    .spop__body {
      padding: var(--space-3);
    }
  }

  // [ icon  name …  locate  × ]: 48px, 12px edges, dragged
  .spop__head {
    @include row(var(--space-2));
    flex: none;
    height: 48px;
    padding: 0 var(--space-2) 0 var(--space-3);
    background: var(--surface-head);
    cursor: move;
    touch-action: none;
    user-select: none;
  }

  .is-dragging .spop__head {
    cursor: grabbing;
  }

  .spop__icon {
    flex: none;
    width: 16px;
    color: var(--text-quiet);
    text-align: center;
  }

  .spop__name {
    @include ellipsis;
    flex: 1;
    min-width: 0;
  }

  .spop__btn {
    display: grid;
    flex: none;
    place-items: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--text-quiet);
    cursor: pointer;
    transition:
      color var(--dur-fast),
      background var(--dur-fast);

    &:hover {
      background: var(--field-hover);
      color: var(--text-strong);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  // vertical only: same as .ed-body: a vertical scrollbar must not open a horizontal one
  .spop__body {
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow: hidden auto;
    overscroll-behavior: contain;
  }
</style>
