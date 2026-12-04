<!--
  A palette slot as a card, like an image's (Field type "image"): its color as a 64px swatch, the
  slot's name in bold (the unsaved dot after it, its room always kept) and under it the hex.
  The page Style tab names where the color comes from: "Site color · #hex" (the site's value)
  while it follows the site, "Custom · #hex" for a page's own. Theme › Color's palette shows
  just the hex. Swatches are always at full color (never dimmed). A droplet button (where a
  image has Media) and the reset arrow (its 32px kept when there is none). The swatch and the
  droplet open the color picker (ColorPickerPopover.svelte) under the swatch, 288px wide.
  The time it is open is one undo step (holdKey color:<edit> until it closes; typing
  or a pause would otherwise seal).
    name, hex (#rrggbb shown), follows (the page Style tab: true the site's, false the page's;
    omitted on Theme › Color's palette), unsaved, onpick(hex)
    reset { on, label, title, run }   edit  its data-edit pointer   live  the editor store
-->
<script>
  import Button from './Button.svelte';
  import ColorPickerPopover from './ColorPickerPopover.svelte';

  let { name, hex, follows, unsaved = false, onpick, reset, edit, live } = $props();

  let open = $state(false);
  let thumb = $state();
  let droplet = $state();
  const toggle = () => (open = !open);
  // the page Style tab: where the color comes from, always with the hex; Theme › Color: just the hex
  const meta = $derived(
    follows === true ? `Site color · ${hex}` : follows === false ? `Custom · ${hex}` : hex,
  );
</script>

<div class={['slot', open && 'is-open']} data-edit={edit}>
  <button
    type="button"
    bind:this={thumb}
    class="slot__thumb"
    style:--swatch={hex}
    title="Pick a color"
    aria-label="{name}: pick a color"
    aria-haspopup="dialog"
    aria-expanded={open}
    onclick={toggle}
  ></button>
  <span class="slot__info">
    <span class="slot__name">{name}<span class={['slot__dot', unsaved && 'is-on']}></span></span>
    <span class="slot__meta">{meta}</span>
  </span>
  <span class="slot__drop" bind:this={droplet}>
    <Button
      variant="ghost"
      icon="droplet"
      aria-label="{name}: pick a color"
      aria-haspopup="dialog"
      aria-expanded={open}
      onclick={toggle}
    />
  </span>
  <span class="slot__reset">
    {#if reset?.on}
      <Button
        variant="ghost"
        icon="rotate-left"
        aria-label={reset.label}
        title={reset.title}
        onclick={reset.run}
      />
    {/if}
  </span>
</div>

<ColorPickerPopover
  {open}
  anchor={thumb}
  ignore={[droplet]}
  label="{name}: color picker"
  value={hex}
  onchange={onpick}
  onclose={() => (open = false)}
  {live}
  holdKey={edit && `color:${edit}`}
/>

<style lang="scss">
  @use '../styles/mixins' as *;

  // as Field's image card: 64px, the swatch its full height at the left, name and meta, buttons
  .slot {
    @include row(var(--space-3));
    height: 64px;
    padding-right: var(--space-2);
    border-radius: var(--radius-md);
    overflow: hidden;
    background: var(--field-bg);
    box-shadow: inset 0 0 0 1px var(--c-line);
  }

  .slot__thumb {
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

  .slot__info {
    flex: 1;
    min-width: 0;
    display: grid;
    font-size: var(--fs-base);
    line-height: 16px;
  }

  .slot__name,
  .slot__meta {
    @include ellipsis;
  }

  .slot__name {
    @include row(var(--space-2));
    color: var(--c-text-strong);
    font-weight: 500;
  }

  // the dot's 6px stay after the name: shown only while unsaved, so nothing shifts
  .slot__dot {
    @include unsaved-dot;
    visibility: hidden;

    &.is-on {
      visibility: visible;
    }
  }

  .slot__meta {
    @include muted;
    color: var(--text-quiet);
    font-variant-numeric: tabular-nums;
  }

  .slot__drop {
    flex: none;
    display: block;
  }

  // the reset arrow's 32px, kept while there is none
  .slot__reset {
    flex: none;
    width: var(--size-control);
    height: var(--size-control);
  }
</style>
