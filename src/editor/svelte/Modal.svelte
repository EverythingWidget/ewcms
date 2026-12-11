<script>
  import { closeOnOutsideClick } from '../lib/modal.js';
  import { closeModal, modal } from './modals.svelte.js';
  import ExplorerHead from './ExplorerHead.svelte';

  /**
   * The one window that blocks the editor: the `<dialog>` on the modal stack, its head (title and ×),
   * its body and its footer.
   * `size`: s (400px), m (520px, the default) or l (1040px); never wider than the window minus 32px.
   * `title`, `icon`, `crumbs`, `sep`, `back` and `onback` are the head's (ExplorerHead); `head` is a
   * snippet that replaces it, and a window with neither (Media, Sources) draws its own heads inside.
   * `children` is the body (`flush`: no padding of its own); the footer is `note` (a Hint at its
   * start) and `actions` (buttons at its end). `onsubmit` makes the body and footer one form.
   * `forced`: Esc and a click outside do nothing (× and the buttons still close it).
   */
  let {
    name,
    size = 'm',
    label = undefined,
    title = '',
    icon = '',
    crumbs = [],
    sep = '',
    back = '',
    onback = undefined,
    head = undefined,
    flush = false,
    forced = false,
    class: cls = '',
    dialog = $bindable(),
    onopen = null,
    ready = null,
    onclose = null,
    onsubmit = null,
    children,
    note,
    actions,
    ...rest
  } = $props();

  const close = () => closeModal(name);

  const FOCUSABLE =
    'input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

  // the first control in the window takes the focus, as it would in a window with no ×
  function opened(el) {
    onopen?.(el);
    if (!el.ownerDocument.activeElement?.closest?.('.modal__head')) return;
    el.querySelector(`.modal__body :is(${FOCUSABLE}), .modal__foot :is(${FOCUSABLE})`)?.focus();
  }

  function submitted(e) {
    e.preventDefault();
    onsubmit?.(e);
  }
</script>

<dialog
  class={['modal__box', `modal__box--${size}`, cls]}
  aria-label={label ?? title}
  bind:this={dialog}
  oncancel={forced ? (e) => e.preventDefault() : undefined}
  {@attach forced ? undefined : closeOnOutsideClick}
  {@attach modal(name, { onopen: opened, ready })}
  {onclose}
  {...rest}
>
  <svelte:element
    this={onsubmit ? 'form' : 'div'}
    class="modal__inner"
    onsubmit={onsubmit ? submitted : undefined}
  >
    {#if head}
      <div class="modal__head">{@render head()}</div>
    {:else if title}
      <div class="modal__head">
        <ExplorerHead {title} {icon} {crumbs} {sep} {back} {onback} onclose={close} />
      </div>
    {/if}
    <div class={['modal__body', flush && 'modal__body--flush']}>{@render children?.()}</div>
    {#if note || actions}
      <footer class="modal__foot">
        {#if note}<div class="modal__note">{@render note()}</div>{/if}
        {@render actions?.()}
      </footer>
    {/if}
  </svelte:element>
</dialog>

<style lang="scss">
  @use '../styles/mixins' as *;

  .modal__box {
    --modal-width: 520px;
    width: min(var(--modal-width), calc(100vw - var(--size-control)));
    max-height: calc(100vh - 64px);
    overflow: hidden;
  }

  .modal__box--s {
    --modal-width: 400px;
  }

  .modal__box--m {
    --modal-width: 520px;
  }

  .modal__box--l {
    --modal-width: 1040px;
  }

  .modal__inner {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    height: 100%;
    max-height: inherit;
    min-height: 0;
  }

  .modal__head {
    grid-row: 1;
  }

  .modal__body {
    grid-row: 2;
    @include stack(var(--space-3));
    align-content: start;
    min-height: 0;
    padding: var(--space-4) var(--space-5) var(--space-5);
    overflow: auto;
  }

  .modal__body--flush {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 0;
    padding: 0;
    overflow: hidden;
  }

  .modal__foot {
    grid-row: 3;
    @include row(var(--space-3));
    justify-content: flex-end;
    height: 56px;
    padding: 0 var(--space-4);
    border-top: 1px solid transparent;

    .modal__note {
      margin-right: auto;
    }
  }
</style>
