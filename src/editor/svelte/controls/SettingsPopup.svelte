<script>
  import { flushSync, tick } from 'svelte';
  import Button from './Button.svelte';
  import PopupConnector from './PopupConnector.svelte';
  import { locate } from '../../overlay/reveal.js';
  import { clampPos } from '../../lib/widget-popup.js';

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
    showLocate = true,
    nav = undefined,
    children,
  } = $props();

  let el = $state();
  let pos = $state({ left: -9999, top: 0 });
  let dragging = $state(false);

  const win = () => ({ vw: innerWidth, vh: innerHeight, h: el?.offsetHeight || 0 });

  function place() {
    const panel = document.querySelector('.app__panel')?.getBoundingClientRect();
    pos = popup.place({ panel, card: card()?.getBoundingClientRect(), ...win() });
  }

  $effect(() => {
    const now = id;
    tick().then(() => {
      if (now !== id) return;
      place();
    });
  });
  $effect(() => {
    const fit = () => (pos = clampPos(pos, win()));
    addEventListener('resize', fit);
    return () => removeEventListener('resize', fit);
  });

  let body = $state();
  let held = 0;

  const natural = () => el.offsetHeight - body.offsetHeight + body.scrollHeight;
  const allowed = () => Math.min(600, innerHeight - 24);

  function measureTabs() {
    const tabs = [...el.querySelectorAll('[role="tab"]')];
    if (tabs.length < 2) return natural();
    const open = tabs.find((t) => t.getAttribute('aria-selected') === 'true');
    let most = 0;
    for (const t of tabs) {
      if (t.getAttribute('aria-selected') !== 'true') {
        t.click();
        flushSync();
      }
      most = Math.max(most, natural());
    }
    if (open && open.getAttribute('aria-selected') !== 'true') {
      open.click();
      flushSync();
    }
    return most;
  }

  function fit(all = false) {
    if (!el || !body) return;
    el.style.height = '';
    held = Math.max(held, all ? measureTabs() : natural());
    el.style.height = held ? Math.min(held, allowed()) + 'px' : '';
    if (!dragging) place();
  }

  $effect(() => {
    const now = id;
    tick().then(() => {
      if (now !== id || !el) return;
      held = 0;
      fit(true);
    });
  });
  $effect(() => {
    if (!body) return;
    const resized = () => fit();
    addEventListener('resize', resized);
    const edited = () => fit();
    for (const type of ['click', 'input', 'change']) body.addEventListener(type, edited);
    const node = body;
    fit(true);
    return () => {
      removeEventListener('resize', resized);
      for (const type of ['click', 'input', 'change']) node.removeEventListener(type, edited);
    };
  });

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
  function onkeydown(e) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    if (el.querySelector('.widget-layout__pop, [aria-expanded="true"]')) return;
    e.stopPropagation();
    close();
  }
  const portal = (node) => {
    document.body.append(node);
    return () => node.remove();
  };
</script>

<div
  class={['settings-popup', `settings-popup--${tone}`, dragging && 'is-dragging']}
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
    class="settings-popup__head"
    role="presentation"
    onpointerdown={grab}
    onpointermove={move}
    onpointerup={drop}
    onpointercancel={drop}
  >
    <i class="fa-solid fa-{icon} settings-popup__icon" title={iconTitle} aria-hidden="true"></i>
    <span class="settings-popup__name">{title}</span>
    {#if showLocate}
      <Button
        variant="ghost"
        icon="location-crosshairs"
        aria-label="Show it in the preview"
        title="Show in preview"
        onclick={() => locate(bridge, id)}
      />
    {/if}
    <Button variant="ghost" icon="xmark" aria-label="Close" title="Close (Esc)" onclick={close} />
  </header>
  {@render nav?.()}
  <div class="settings-popup__body" bind:this={body}>
    {@render children?.()}
  </div>
</div>
<PopupConnector kind={tone} {id} />

<style lang="scss">
  @use '../../styles/mixins' as *;

  .settings-popup {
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

  .settings-popup--widget {
    @include surface(
      var(--c-widget-card),
      color-mix(in srgb, var(--c-widget-accent) 9%, var(--c-widget-card)),
      $quiet: 45%
    );
    box-shadow: var(--shadow-pop-widget);

    .settings-popup__name {
      color: var(--c-widget-accent);
    }
  }

  .settings-popup--section {
    @include surface(var(--c-card), color-mix(in srgb, var(--white) 9%, var(--c-card)));
    box-shadow: var(--shadow-pop-section);

    .settings-popup__name {
      color: var(--c-text);
    }
  }

  .settings-popup--page {
    @include surface(
      var(--c-page-card),
      color-mix(in srgb, var(--white) 9%, var(--c-page-card))
    );
    --c-accent: var(--c-page-accent);
    box-shadow: var(--shadow-pop-section);
  }

  .settings-popup__head {
    @include row(var(--space-2));
    flex: none;
    height: var(--size-row);
    padding: 0 var(--space-2) 0 var(--space-3);
    background: var(--surface-head);
    cursor: move;
    touch-action: none;
    user-select: none;
  }

  .is-dragging .settings-popup__head {
    cursor: grabbing;
  }

  .settings-popup__icon {
    flex: none;
    width: 16px;
    color: var(--c-text-quiet);
    text-align: center;
  }

  .settings-popup__name {
    @include ellipsis;
    flex: 1;
    min-width: 0;
  }

  .settings-popup > :global(.tabs) {
    flex: none;
  }

  .settings-popup > :global(.tabs) :global(.tabs__btn) {
    height: var(--size-row);
  }

  // vertical only: same as .app__body: a vertical scrollbar must not open a horizontal one
  .settings-popup__body {
    flex: 1;
    min-width: 0;
    min-height: 0;
    padding: var(--space-3);
    overflow: hidden auto;
    overscroll-behavior: contain;
  }
</style>
