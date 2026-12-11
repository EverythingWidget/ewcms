<script>
  import Input from '../controls/Input.svelte';
  import { untrack } from 'svelte';
  import Button from '../controls/Button.svelte';
  import Field from './Field.svelte';
  import { ui } from '../state/ui.svelte.js';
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
  } from '../../lib/color-math.js';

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
  const EDGE = 8;

  let hsb = $state(rgbToHsb(hexToRgb(untrack(() => value))));
  const hex = $derived(rgbToHex(hsbToRgb(hsb)));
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

<div class="color-picker">
  <div class="color-picker__stage">
    <div
      class="color-picker__sq"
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
        class="color-picker__ring"
        style:left="calc({EDGE}px + {hsb[1] / 100} * (100% - {2 * EDGE}px))"
        style:top="calc({EDGE}px + {1 - hsb[2] / 100} * (100% - {2 * EDGE}px))"
        style:background={hex}
      ></span>
    </div>
    <div
      class="color-picker__hue"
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
        class="color-picker__ring"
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

  <div class="color-picker__vals">
    <span class="color-picker__eye" inert={!dropper} aria-hidden={!dropper}>
      <Button icon="eye-dropper" aria-label="Pick a color from the page" onclick={pickFromPage} />
    </span>
    {#if format === 'hex'}
      <div class="color-picker__hex">
        <span class="color-picker__affix" aria-hidden="true">#</span>
        <Input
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
      <div class="color-picker__chans">
        {#each CHANNELS[format] as name, i (name)}
          <Input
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
  @use '../../styles/mixins' as *;

  .color-picker {
    @include stack(var(--space-2));
    min-width: 0;
  }

  .color-picker__stage {
    display: grid;
    grid-template-columns: 1fr 16px;
    gap: var(--space-2);
    height: 224px;
  }

  .color-picker__sq,
  .color-picker__hue {
    position: relative;
    touch-action: none;
    cursor: crosshair;

    &:focus-visible {
      @include focus-ring;
    }
  }

  .color-picker__sq {
    border-radius: var(--radius-md);
    background:
      linear-gradient(to bottom, transparent, var(--black)),
      linear-gradient(to right, var(--white), var(--hue));
  }

  .color-picker__hue {
    width: 16px;
    border-radius: var(--radius-pill);
    background: linear-gradient(to bottom, red, yellow, lime, cyan, blue, magenta, red);
  }

  .color-picker__ring {
    position: absolute;
    z-index: 1;
    width: 16px;
    height: 16px;
    box-sizing: border-box;
    border: 2px solid var(--white);
    border-radius: var(--radius-round);
    box-shadow:
      0 0 0 1px var(--black-a35),
      0 1px 2px var(--black-a40);
    transform: translate(-50%, -50%);
    pointer-events: none;
  }

  .color-picker__hue .color-picker__ring {
    left: 50%;
  }

  .color-picker__vals {
    display: grid;
    grid-template-columns: var(--size-control) minmax(0, 1fr);
    gap: var(--space-2);
    height: var(--size-control);
  }

  .color-picker__eye {
    display: block;

    &[inert] {
      visibility: hidden;
    }
  }

  .color-picker__hex,
  .color-picker__chans {
    position: relative;
    min-width: 0;
  }

  .color-picker__chans {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-1);
  }

  .color-picker__hex :global(.field__input),
  .color-picker__chans :global(.field__input) {
    width: 100%;
    height: var(--size-control);
    box-sizing: border-box;
    font-family: var(--f-mono);
    font-variant-numeric: tabular-nums;
    text-transform: uppercase;
  }

  .color-picker__hex :global(.field__input) {
    padding-left: 20px;
  }

  .color-picker__affix {
    position: absolute;
    top: 0;
    bottom: 0;
    left: var(--space-2);
    @include row;
    color: var(--c-text-quiet);
    font-family: var(--f-mono);
    font-size: var(--fs-sm);
    pointer-events: none;
  }
</style>
