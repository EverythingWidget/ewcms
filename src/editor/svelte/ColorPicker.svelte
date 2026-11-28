<!--
  The editor's colour picker, the body of a popover (ColorSlot.svelte): a saturation / brightness
  square, a hue slider, then the tabs Hex / RGB / HSL / HSB (the last one used, ui.colorFormat,
  is the one it reopens on) over one row of the eyedropper and the values. The square, the slider and the
  values are one colour; a drag or a typed value is onchange(#rrggbb) at once. The time the
  picker is open is one undo step (ColorSlot holds the store key until it closes). No opacity: a
  colour is #rrggbb, nothing else is ever written. The values
  row is the same height on every tab, and the eyedropper's room is kept where the browser has
  none (window.EyeDropper), so switching tabs or browsers moves nothing.
    value  #rrggbb       onchange(hex)
-->
<script>
  import { untrack } from 'svelte';
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import { ui } from './ui.svelte.js';
  import {
    CHANNEL_MAX,
    channelsOf,
    exactChannels,
    hexToRgb,
    hsbFromChannels,
    hsbToRgb,
    parseHex,
    rgbToHex,
    rgbToHsb,
  } from '../lib/color-math.js';

  let { value, onchange } = $props();

  const FORMATS = [
    ['hex', 'Hex'],
    ['rgb', 'RGB'],
    ['hsl', 'HSL'],
    ['hsb', 'HSB'],
  ];
  const CHANNELS = {
    rgb: ['Red', 'Green', 'Blue'],
    hsl: ['Hue', 'Saturation', 'Lightness'],
    hsb: ['Hue', 'Saturation', 'Brightness'],
  };
  const EDGE = 8; // the rings' half: a handle at 0 or 100% stays inside its track

  // the colour as hue / saturation / brightness (a grey keeps its hue while it is dragged)
  let hsb = $state(rgbToHsb(hexToRgb(untrack(() => value))));
  const hex = $derived(rgbToHex(hsbToRgb(hsb)));
  // changed from outside (a reset, an undo): follow it
  $effect(() => {
    const v = parseHex(value);
    if (v && v !== untrack(() => hex)) hsb = rgbToHsb(hexToRgb(v));
  });
  function set(next) {
    hsb = next;
    const h = rgbToHex(hsbToRgb(next));
    if (h !== parseHex(value)) onchange(h);
  }
  const fromHex = (h) => set(rgbToHsb(hexToRgb(h)));

  // ---- the square (x: saturation, y: brightness) and the hue slider (y)
  const at = (e, axis) => {
    const r = e.currentTarget.getBoundingClientRect();
    const [from, size, to] =
      axis === 'x' ? [r.left, r.width, e.clientX] : [r.top, r.height, e.clientY];
    return Math.min(1, Math.max(0, (to - from - EDGE) / (size - 2 * EDGE)));
  };
  const dragSquare = (e) => set([hsb[0], at(e, 'x') * 100, (1 - at(e, 'y')) * 100]);
  const dragHue = (e) => set([at(e, 'y') * 360, hsb[1], hsb[2]]);
  const grab = (move) => (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    move(e);
  };
  const drag = (move) => (e) => e.currentTarget.hasPointerCapture(e.pointerId) && move(e);
  // arrows: 1, with Shift 10
  function keys(e, step) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[
      e.key
    ];
    if (!d) return;
    e.preventDefault();
    step(d[0] * (e.shiftKey ? 10 : 1), d[1] * (e.shiftKey ? 10 : 1));
  }
  const clamp = (n, max) => Math.min(max, Math.max(0, n));
  const keySquare = (e) =>
    keys(e, (x, y) => set([hsb[0], clamp(hsb[1] + x, 100), clamp(hsb[2] + y, 100)]));
  const keyHue = (e) => keys(e, (x, y) => set([clamp(hsb[0] + x - y, 360), hsb[1], hsb[2]]));

  // ---- the values: a field shows what was typed in it while it has focus
  const format = $derived(ui.colorFormat);
  const chans = $derived(format === 'hex' ? [] : channelsOf(format, hsb));
  let editing = $state(null);
  let draft = $state('');
  const focusing = (key, text) => (e) => {
    editing = key;
    draft = text;
    e.currentTarget.select();
  };
  function typeHex(e) {
    draft = e.currentTarget.value;
    if (/^#?[0-9a-f]{6}$/i.test(draft.trim())) fromHex(parseHex(draft));
  }
  function endHex(e) {
    const h = parseHex(e.currentTarget.value);
    if (h) fromHex(h);
    editing = null;
  }
  function typeChannel(i, text) {
    draft = text;
    const n = Number(text);
    if (text.trim() === '' || !Number.isFinite(n)) return;
    const values = exactChannels(format, hsb);
    values[i] = n;
    set(hsbFromChannels(format, values));
  }

  // ---- the eyedropper (Chromium's; its room stays where there is none)
  const dropper = typeof window !== 'undefined' && 'EyeDropper' in window;
  async function pickFromPage() {
    try {
      const h = parseHex((await new window.EyeDropper().open()).sRGBHex);
      if (h) fromHex(h);
    } catch {
      // cancelled (Esc)
    }
  }
</script>

<div class="pk">
  <div class="pk__stage">
    <div
      class="pk__sq"
      style:--hue="hsl({hsb[0]} 100% 50%)"
      role="slider"
      tabindex="0"
      aria-label="Saturation and brightness"
      aria-valuenow={Math.round(hsb[1])}
      aria-valuetext="{Math.round(hsb[1])}% saturation, {Math.round(hsb[2])}% brightness"
      onpointerdown={grab(dragSquare)}
      onpointermove={drag(dragSquare)}
      onkeydown={keySquare}
    >
      <span
        class="pk__ring"
        style:left="calc({EDGE}px + {hsb[1] / 100} * (100% - {2 * EDGE}px))"
        style:top="calc({EDGE}px + {1 - hsb[2] / 100} * (100% - {2 * EDGE}px))"
        style:background={hex}
      ></span>
    </div>
    <div
      class="pk__hue"
      role="slider"
      tabindex="0"
      aria-label="Hue"
      aria-valuemin="0"
      aria-valuemax="360"
      aria-valuenow={Math.round(hsb[0])}
      onpointerdown={grab(dragHue)}
      onpointermove={drag(dragHue)}
      onkeydown={keyHue}
    >
      <span
        class="pk__ring"
        style:top="calc({EDGE}px + {hsb[0] / 360} * (100% - {2 * EDGE}px))"
        style:background="hsl({hsb[0]} 100% 50%)"
      ></span>
    </div>
  </div>

  <Field
    bare
    label="Format"
    type="seg"
    options={FORMATS}
    value={format}
    onvalue={(v) => (ui.colorFormat = v)}
  />

  <div class="pk__vals">
    <span class="pk__eye" inert={!dropper} aria-hidden={!dropper}>
      <Button square icon="eye-dropper" label="Pick a color from the page" onclick={pickFromPage} />
    </span>
    {#if format === 'hex'}
      <div class="pk__hex">
        <span class="pk__affix" aria-hidden="true">#</span>
        <input
          class="tf__input"
          aria-label="Hex"
          spellcheck="false"
          maxlength="7"
          value={editing === 'hex' ? draft : hex.slice(1)}
          onfocus={focusing('hex', hex.slice(1))}
          oninput={typeHex}
          onblur={endHex}
          onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </div>
    {:else}
      <div class="pk__chans">
        {#each CHANNELS[format] as name, i (name)}
          <input
            class="tf__input"
            inputmode="numeric"
            aria-label="{name} (0–{CHANNEL_MAX[format][i]})"
            value={editing === i ? draft : chans[i]}
            onfocus={focusing(i, String(chans[i]))}
            oninput={(e) => typeChannel(i, e.currentTarget.value)}
            onblur={() => (editing = null)}
            onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
        {/each}
      </div>
    {/if}
  </div>
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .pk {
    @include stack(var(--space-2));
    min-width: 0;
  }

  // 288 − 16 padding = 272: a 248px wide, 224px tall square, 8px, the 16px hue slider
  .pk__stage {
    display: grid;
    grid-template-columns: 1fr 16px;
    gap: var(--space-2);
    height: 224px;
  }

  .pk__sq,
  .pk__hue {
    position: relative;
    touch-action: none;
    cursor: crosshair;

    &:focus-visible {
      @include focus-ring;
    }
  }

  .pk__sq {
    border-radius: var(--radius-md);
    background:
      linear-gradient(to bottom, transparent, var(--black)),
      linear-gradient(to right, var(--white), var(--hue));
  }

  .pk__hue {
    width: 16px;
    border-radius: var(--radius-pill);
    background: linear-gradient(to bottom, red, yellow, lime, cyan, blue, magenta, red);
  }

  // the handle: a white ring on the colour it holds
  .pk__ring {
    position: absolute;
    z-index: 1;
    width: 16px;
    height: 16px;
    box-sizing: border-box;
    border: 2px solid var(--white);
    border-radius: var(--radius-round);
    box-shadow:
      0 0 0 1px rgb(0 0 0 / 0.35),
      0 1px 2px rgb(0 0 0 / 0.4);
    transform: translate(-50%, -50%);
    pointer-events: none;
  }

  .pk__hue .pk__ring {
    left: 50%;
  }

  // the eyedropper's 32px, then the values: one 32px row whatever the tab (or the browser)
  .pk__vals {
    display: grid;
    grid-template-columns: 32px minmax(0, 1fr);
    gap: var(--space-2);
    height: var(--size-control);
  }

  .pk__eye {
    display: block;

    &[inert] {
      visibility: hidden;
    }
  }

  .pk__hex,
  .pk__chans {
    position: relative;
    min-width: 0;
  }

  .pk__chans {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-1);
  }

  .pk__hex .tf__input,
  .pk__chans .tf__input {
    width: 100%;
    height: var(--size-control);
    box-sizing: border-box;
    font-family: var(--f-mono);
    font-variant-numeric: tabular-nums;
    text-transform: uppercase;
  }

  .pk__hex .tf__input {
    padding-left: 20px;
  }

  .pk__affix {
    position: absolute;
    top: 0;
    bottom: 0;
    left: var(--space-2);
    @include row;
    color: var(--text-quiet);
    font-family: var(--f-mono);
    font-size: var(--fs-sm);
    pointer-events: none;
  }
</style>
