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
      onsubmit?.(e);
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
