<!--
  The slider: a number on a range, as a track and a number box (a Field of type="slider" renders
  it; one per full row). The track takes the row; the box is 4 characters wide (mono), its unit
  after it, outside the box. A drag on the track or the arrow keys set the value (Shift and
  Page Up / Down: ten steps, Home / End: the ends); typing in the box sets it on every valid
  input, and the box shows the value again on blur. Its handle is the color picker's ring (16px,
  white, kept inside the track); hover, drag and focus turn it the accent with the curtain
  timeline's halo. Disabled: quiet colors (no opacity), the same size. Nothing moves as the value
  changes: the box is the same width for every value.
    value, min, max, step   the number and its range (lib/slider.js snaps to step)
    unit       shown after the box ('%', 's', 'px'), optional
    label      the track's and the box's accessible name (the Field shows it)
    id         the box's id (the Field's label points to it)
    origin     where the fill starts (min; 0 for a range below and above 0)
    disabled   inert, quiet
    onvalue(v) each change
    onfocus    the field was focused (a Field's onfocus)
-->
<script>
  import { formatValue, keyValue, shareOf, snap, typedValue, valueAt } from '../lib/slider.js';

  let {
    value,
    min = 0,
    max = 100,
    step = 1,
    unit = '',
    label = '',
    id,
    origin,
    disabled = false,
    onvalue,
    onfocus,
  } = $props();

  // the handle's half: at min and max it stays inside the track
  const EDGE = 8;
  const range = $derived({ min, max, step });
  const now = $derived(snap(value ?? origin ?? min, range));
  const from = $derived(shareOf(origin ?? min, range));
  const at = $derived(shareOf(now, range));

  let track = $state();
  let dragging = $state(false);
  // the box's text while typing (else the value)
  let typed = $state(null);

  function set(v) {
    if (disabled || v === null || v === now) return;
    onvalue?.(v);
  }
  const fromPointer = (e) => {
    const r = track.getBoundingClientRect();
    set(valueAt(e.clientX - r.left, r.width, range, EDGE));
  };
  function down(e) {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    track.focus();
    track.setPointerCapture?.(e.pointerId);
    dragging = true;
    onfocus?.();
    fromPointer(e);
  }
  function move(e) {
    if (dragging) fromPointer(e);
  }
  function up(e) {
    dragging = false;
    if (track?.hasPointerCapture?.(e.pointerId)) track.releasePointerCapture(e.pointerId);
  }
  function key(e) {
    const v = keyValue(e.key, now, range, e.shiftKey);
    if (v === null) return;
    e.preventDefault();
    onfocus?.();
    set(v);
  }
  function type(e) {
    typed = e.currentTarget.value;
    set(typedValue(typed, range));
  }
  // the arrow keys step in the box too
  function boxKey(e) {
    if (e.key === 'Enter') return e.currentTarget.blur();
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    typed = null;
    set(keyValue(e.key, now, range, e.shiftKey));
  }

  // the handle's and the fill's left edge, inside the track's edges
  const pos = (share) => `calc(${EDGE}px + ${share} * (100% - ${2 * EDGE}px))`;
</script>

<div class={['slider', dragging && 'is-dragging', disabled && 'is-disabled']}>
  <div
    bind:this={track}
    class="slider__track"
    role="slider"
    tabindex={disabled ? -1 : 0}
    aria-label={label}
    aria-valuemin={min}
    aria-valuemax={max}
    aria-valuenow={now}
    aria-valuetext={`${formatValue(now, step)}${unit}`}
    aria-disabled={disabled || undefined}
    onpointerdown={down}
    onpointermove={move}
    onpointerup={up}
    onpointercancel={up}
    onlostpointercapture={() => (dragging = false)}
    onkeydown={key}
  >
    <span class="slider__rail" aria-hidden="true">
      <span
        class="slider__fill"
        style:left={pos(Math.min(from, at))}
        style:right={`calc(100% - ${pos(Math.max(from, at))})`}
      ></span>
    </span>
    <span class="slider__handle" style:left={pos(at)} aria-hidden="true"></span>
  </div>
  <input
    {id}
    class="tf__input slider__box"
    type="text"
    inputmode="decimal"
    spellcheck="false"
    autocomplete="off"
    aria-label={label}
    {disabled}
    value={typed ?? formatValue(now, step)}
    onfocus={() => onfocus?.()}
    oninput={type}
    onblur={() => (typed = null)}
    onkeydown={boxKey}
  />
  {#if unit}<span class="slider__unit" aria-hidden="true">{unit}</span>{/if}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  // the track takes the row; the box (4 characters) and its unit after it
  .slider {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto auto;
    align-items: center;
    gap: var(--space-2);
    height: var(--size-control);
  }

  .slider__track {
    position: relative;
    height: var(--size-control);
    border-radius: var(--radius-md);
    touch-action: none;
    cursor: ew-resize;
    outline: none;

    &:focus-visible {
      box-shadow: var(--focus-ring);
    }
  }

  .slider__rail {
    position: absolute;
    top: 50%;
    right: 0;
    left: 0;
    height: 4px;
    transform: translateY(-50%);
    border-radius: var(--radius-pill);
    background: var(--field-bg);
  }

  .slider__fill {
    position: absolute;
    top: 0;
    bottom: 0;
    border-radius: inherit;
    background: var(--c-text-muted);
    transition: background-color var(--dur-fast);
  }

  // the color picker's ring (ColorPicker.svelte .pk__ring)
  .slider__handle {
    position: absolute;
    top: 50%;
    width: 16px;
    height: 16px;
    box-sizing: border-box;
    border: 2px solid var(--white);
    border-radius: var(--radius-round);
    background: var(--c-text-muted);
    box-shadow:
      0 0 0 1px var(--black-a35),
      0 1px 2px var(--black-a40);
    transform: translate(-50%, -50%);
    pointer-events: none;
    transition:
      background-color var(--dur-fast),
      box-shadow var(--dur-fast);
  }

  .slider__track:hover .slider__fill {
    background: var(--c-text);
  }

  .slider__track:hover .slider__handle {
    background: var(--c-text);
  }

  // dragging or focused: the accent, with the curtain timeline's halo
  .slider.is-dragging .slider__handle,
  .slider__track:focus-visible .slider__handle {
    background: var(--c-accent);
    box-shadow:
      0 0 0 1px var(--black-a60),
      0 0 0 4px color-mix(in srgb, var(--c-accent) 18%, transparent);
  }

  // 4 characters of the mono font, whatever the value (no shift as it changes)
  .slider__box {
    box-sizing: content-box;
    width: 4ch;
    height: calc(var(--size-control) - 2 * var(--space-2));
    font-family: var(--f-mono);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  .slider__unit {
    color: var(--c-text-faint);
    font-size: var(--fs-sm);
    line-height: 16px;
  }

  .slider.is-disabled {
    .slider__track {
      cursor: default;
    }

    .slider__fill,
    .slider__handle {
      background: var(--c-text-faint);
    }

    .slider__handle {
      border-color: var(--c-text-muted);
    }

    .slider__box {
      background: var(--field-bg-dim);
      color: var(--c-text-faint);
    }
  }
</style>
