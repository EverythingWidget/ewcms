<!--
  The quiet reset arrow (rotate-left): a field's label, a color fill's label, and a theme
  card's bar. One look. Its size comes from context, not a prop:
    --reset-size   16px by default (a theme card's bar); a field's label row (.tf__label)
                   sets it to --size-label (24px), and there it is a ghost hit area:
                   no fill at rest, --field-hover on hover, 8px radius (--radius-md).
  shown: false keeps the button in place but hidden (visibility), so nothing shifts.
  The reserved slot around a color reset (.crole__end, .rcolors__reset) uses the same
  --reset-size.
-->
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
  @use '../styles/mixins' as *;

  // 16px on a theme card's bar; --size-label (24px) in a field's label, set there.
  .reset-arrow {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: var(--reset-size, 16px);
    height: var(--reset-size, 16px);
    margin-left: auto;
    padding: 0;
    border: 0;
    border-radius: var(--reset-radius, 0);
    background: none;
    color: var(--c-text-muted);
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
