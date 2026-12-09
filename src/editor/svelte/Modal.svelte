<!--
  A window that blocks the editor (the modal stack, modals.svelte.js): the <dialog
  class="modal__box"> every small modal is, with its title (h3.modal__title), its content, and
  its buttons in a footer (footer.modal__actions). Add page (AddPageModal.svelte) and Make synced
  (MakeSyncedModal.svelte) use it; a click outside the box or Esc closes it.

    name      the modal's name in the stack ('addPage', 'makeSynced')
    label     aria-label of the dialog (default: the title)
    title     the heading
    class     extra class on the dialog (its width)
    dialog    bindable: the dialog element
    onopen    called when it opens
    onclose   called when it closes
    onsubmit  the form's submit (Enter in a field): the main button's action
    children  the content
    actions   snippet: the buttons (Cancel, the main one)
-->
<script>
  import { closeOnOutsideClick } from '../lib/modal.js';
  import { modal } from './modals.svelte.js';

  let {
    name,
    label = undefined,
    title = '',
    class: cls = '',
    dialog = $bindable(),
    onopen = null,
    onclose = null,
    onsubmit = null,
    children,
    actions,
  } = $props();
</script>

<dialog
  class={['modal__box', cls]}
  aria-label={label ?? title}
  bind:this={dialog}
  {@attach closeOnOutsideClick}
  {@attach modal(name, { onopen })}
  {onclose}
>
  <form
    onsubmit={(e) => {
      e.preventDefault();
      onsubmit?.();
    }}
  >
    {#if title}<h3 class="modal__title">{title}</h3>{/if}
    {@render children?.()}
    {#if actions}
      <footer class="modal__actions">{@render actions()}</footer>
    {/if}
  </form>
</dialog>

<style lang="scss">
  @use '../styles/mixins' as *;

  form {
    @include stack(var(--space-3));
  }

  .modal__title {
    margin: 0;
  }
</style>
