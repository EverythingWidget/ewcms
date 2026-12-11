<!--
  A dialog's shell, drawn in place (not on the top layer): the real .dialog__box with the real
  ExplorerHead, a body and an optional footer.
    title, icon ('fa-…'), crumbs   ExplorerHead's      width, height   the box (default 720 × 480)
    children  the body            foot  snippet: the footer's content (hint, buttons)
-->
<script>
  import ExplorerHead from '../../src/editor/svelte/dialogs/ExplorerHead.svelte';

  let {
    title,
    icon = 'fa-window-maximize',
    crumbs = [],
    width = '720px',
    height = '480px',
    children,
    foot,
  } = $props();
</script>

<div class="dialog__box kit-dialog" role="dialog" aria-label={title} style:width style:height>
  <ExplorerHead {title} {icon} {crumbs} onclose={() => {}} />
  <div class="kit-dialog__body">{@render children?.()}</div>
  {#if foot}<footer class="kit-dialog__foot">{@render foot()}</footer>{/if}
</div>

<style lang="scss">
  .kit-dialog.kit-dialog {
    position: relative;
    inset: auto;
    transform: none;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    max-width: none;
    max-height: none;
    margin: 0;
    padding: 0;
    overflow: hidden;
  }

  .kit-dialog__body {
    padding: var(--space-4);
    overflow: auto;
  }

  .kit-dialog__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    height: 56px;
    padding: 0 var(--space-4);
    border-top: 1px solid var(--c-line);
  }
</style>
