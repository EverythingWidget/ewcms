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
    nav = undefined,
    side = false,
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
  class={[
    'dialog__box',
    `dialog__box--${size}`,
    nav && 'dialog__box--tabbed',
    nav && side && 'dialog__box--side',
    cls,
  ]}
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
    {#if nav}<div class="dialog__nav">{@render nav()}</div>{/if}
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
    --dialog-width: 680px;
  }

  .dialog__box--l {
    --dialog-width: 1040px;
  }

  .dialog__box--tabbed {
    height: min(var(--dialog-height, 640px), calc(100vh - 64px));
  }

  .dialog__box--l.dialog__box--tabbed {
    --dialog-height: 720px;
  }

  .dialog__inner {
    display: grid;
    grid-template:
      'head' auto
      'body' minmax(0, 1fr)
      'foot' auto / minmax(0, 1fr);
    height: 100%;
    max-height: inherit;
    min-height: 0;
  }

  .dialog__box--tabbed .dialog__inner {
    grid-template-rows: auto auto minmax(0, 1fr) auto;
    grid-template-areas: 'head' 'nav' 'body' 'foot';
  }

  .dialog__box--side .dialog__inner {
    grid-template:
      'head head' auto
      'nav body' minmax(0, 1fr)
      'foot foot' auto / 200px minmax(0, 1fr);
  }

  .dialog__head {
    grid-area: head;
  }

  .dialog__nav {
    grid-area: nav;
    min-width: 0;
    padding: 0 var(--space-5);
  }

  .dialog__box--side .dialog__nav {
    min-height: 0;
    padding: var(--space-3) 0;
    overflow: auto;
    box-shadow: inset -1px 0 0 var(--c-tab-line);
  }

  .dialog__body {
    grid-area: body;
    @include stack(var(--space-3));
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    min-width: 0;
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
    grid-area: foot;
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
