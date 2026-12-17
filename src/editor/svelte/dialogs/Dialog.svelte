<script>
  import { closeOnOutsideClick } from './dialog.js';
  import { attachDialog, closeDialog } from './dialogs.svelte.js';
  import ExplorerHead from './ExplorerHead.svelte';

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

  const close = () => closeDialog(name);

  const FOCUSABLE =
    'input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

  // the first control in the window takes the focus, as it would in a window with no ×
  function opened(el) {
    onopen?.(el);
    if (!el.ownerDocument.activeElement?.closest?.('.dialog__head')) return;
    el.querySelector(`.dialog__body :is(${FOCUSABLE}), .dialog__foot :is(${FOCUSABLE})`)?.focus();
  }

  function submitted(e) {
    e.preventDefault();
    onsubmit?.(e);
  }
</script>

<dialog
  class={['dialog__box', `dialog__box--${size}`, cls]}
  aria-label={label ?? title}
  bind:this={dialog}
  oncancel={forced ? (e) => e.preventDefault() : undefined}
  {@attach forced ? undefined : closeOnOutsideClick}
  {@attach attachDialog(name, { onopen: opened, ready })}
  {onclose}
  {...rest}
>
  <svelte:element
    this={onsubmit ? 'form' : 'div'}
    class="dialog__inner"
    onsubmit={onsubmit ? submitted : undefined}
  >
    {#if head}
      <div class="dialog__head">{@render head()}</div>
    {:else if title}
      <div class="dialog__head">
        <ExplorerHead {title} {icon} {crumbs} {sep} {back} {onback} onclose={close} />
      </div>
    {/if}
    <div class={['dialog__body', flush && 'dialog__body--flush']}>{@render children?.()}</div>
    {#if note || actions}
      <footer class="dialog__foot">
        {#if note}<div class="dialog__note">{@render note()}</div>{/if}
        {@render actions?.()}
      </footer>
    {/if}
  </svelte:element>
</dialog>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .dialog__box {
    --dialog-width: 520px;
    width: min(var(--dialog-width), calc(100vw - var(--size-control)));
    max-height: calc(100vh - 64px);
    overflow: hidden;
  }

  .dialog__box--s {
    --dialog-width: 400px;
  }

  .dialog__box--m {
    --dialog-width: 520px;
  }

  .dialog__box--l {
    --dialog-width: 1040px;
  }

  .dialog__inner {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    height: 100%;
    max-height: inherit;
    min-height: 0;
  }

  .dialog__head {
    grid-row: 1;
  }

  .dialog__body {
    grid-row: 2;
    @include stack(var(--space-3));
    align-content: start;
    min-height: 0;
    padding: var(--space-4) var(--space-5) var(--space-5);
    overflow: auto;
  }

  .dialog__body--flush {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
    gap: 0;
    padding: 0;
    overflow: hidden;
  }

  .dialog__foot {
    grid-row: 3;
    @include row(var(--space-3));
    justify-content: flex-end;
    height: 56px;
    padding: 0 var(--space-4);
    border-top: 1px solid transparent;

    .dialog__note {
      margin-right: auto;
    }
  }
</style>
