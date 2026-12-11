<script>
  let {
    shown = true,
    title,
    label,
    onclick,
  } = $props();
</script>

<button
  type="button"
  class={['reset-arrow', shown && 'is-on']}
  {title}
  aria-label={label}
  aria-hidden={shown ? undefined : 'true'}
  tabindex={shown ? 0 : -1}
  {onclick}
  ><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></button
>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .reset-arrow {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: var(--reset-size, 16px);
    height: var(--reset-size, 16px);
    margin-inline-start: auto;
    padding: 0;
    border: 0;
    border-radius: var(--reset-radius, 0);
    background: none;
    color: var(--c-text-quiet);
    font-size: var(--fs-xs);
    visibility: hidden;
    pointer-events: none;

    &.is-on {
      visibility: visible;
      pointer-events: auto;
      cursor: pointer;
    }

    &.is-on:hover {
      background: var(--reset-hover-bg, none);
      color: var(--reset-hover-color, var(--c-text));
    }

    &:focus-visible {
      @include focus-ring;
    }
  }
</style>
