<script>
  import Button from './Button.svelte';

  let {
    message = '',
    confirmLabel = 'Delete',
    cancelLabel = 'Cancel',
    icon = 'trash',
    disabled = false,
    oncancel,
    onconfirm,
    body,
    class: className = '',
    ...rest
  } = $props();

  const focusCancel = (el) => {
    el.querySelector('button')?.focus();
  };
</script>

<div class={['confirm-row', className]} {...rest}>
  {#if message}
    <span class="confirm-row__message">{message}</span>
  {/if}
  {#if body}
    {@render body()}
  {/if}
  <span class="confirm-row__actions" {@attach focusCancel}>
    <Button onclick={oncancel}>{cancelLabel}</Button>
    <Button variant="danger" {icon} {disabled} onclick={onconfirm}>{confirmLabel}</Button>
  </span>
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .confirm-row {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    color: var(--c-text);
    font-size: var(--fs-sm);
  }

  .confirm-row__actions {
    @include row(var(--space-2));
    flex: none;
  }
</style>
