<script>
  import Button from '../controls/Button.svelte';
  import ResetArrow from '../controls/ResetArrow.svelte';
  import ColorWell from './ColorWell.svelte';

  let { name, hex, follows, unsaved = false, onpick, reset, edit, live } = $props();

  let open = $state(false);
  let thumb = $state();
  let droplet = $state();
  const meta = $derived(
    follows === true ? `Site color · ${hex}` : follows === false ? `Custom · ${hex}` : hex,
  );
</script>

<div class={['color-slot', open && 'is-open']} data-edit={edit}>
  <ColorWell
    bind:open
    anchor={thumb}
    ignore={[droplet]}
    label="{name}: color picker"
    value={hex}
    onchange={onpick}
    {live}
    holdKey={edit && `color:${edit}`}
  >
    {#snippet trigger({ toggle })}
      <button
        type="button"
        bind:this={thumb}
        class="color-slot__thumb"
        style:--swatch={hex}
        title="Pick a color"
        aria-label="{name}: pick a color"
        aria-haspopup="dialog"
        aria-expanded={open}
        onclick={toggle}
      ></button>
    {/snippet}
  </ColorWell>
  <span class="color-slot__info">
    <span class="color-slot__name">{name}<span class={['color-slot__dot', unsaved && 'is-on']}></span></span>
    <span class="color-slot__meta">{meta}</span>
  </span>
  <span class="color-slot__drop" bind:this={droplet}>
    <Button
      variant="ghost"
      icon="droplet"
      aria-label="{name}: pick a color"
      aria-haspopup="dialog"
      aria-expanded={open}
      onclick={() => (open = !open)}
    />
  </span>
  <span class="color-slot__reset">
    <ResetArrow shown={!!reset?.on} label={reset?.label} title={reset?.title} onclick={() => reset?.on && reset.run()} />
  </span>
</div>


<style lang="scss">
  @use '../../styles/mixins' as *;

  .color-slot {
    @include row(var(--space-3));
    height: 64px;
    padding-right: var(--space-2);
    border-radius: var(--radius-md);
    overflow: hidden;
    background: var(--field-bg);
  }

  .color-slot__thumb {
    flex: none;
    position: relative;
    width: 64px;
    height: 64px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-md) 0 0 var(--radius-md);
    background: var(--swatch);
    cursor: pointer;

    &::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: inherit;
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--white) 24%, transparent);
      pointer-events: none;
    }

    &:focus-visible,
    .is-open & {
      @include focus-ring;
    }
  }

  .color-slot__info {
    flex: 1;
    min-width: 0;
    display: grid;
    font-size: var(--fs-base);
    line-height: var(--lh-16);
  }

  .color-slot__name,
  .color-slot__meta {
    @include ellipsis;
  }

  .color-slot__name {
    @include row(var(--space-2));
    color: var(--c-text-strong);
    font-weight: var(--fw-medium);
  }

  .color-slot__dot {
    @include unsaved-dot;
    visibility: hidden;

    &.is-on {
      visibility: visible;
    }
  }

  .color-slot__meta {
    @include muted;
    color: var(--c-text-quiet);
    font-variant-numeric: tabular-nums;
  }

  .color-slot__drop {
    flex: none;
    display: block;
  }

  .color-slot__reset {
    flex: none;
    width: var(--size-control);
    height: var(--size-control);
  }
</style>
