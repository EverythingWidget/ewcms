<script>
  import SectionIcon from './SectionIcon.svelte';

  let {
    options = [],
    value,
    onchange,
    onfocus,
    label,
    labelledby,
    describedBy,
    title,
    mode = 'radio',
    variant = 'bar',
    disabled = false,
    content,
    class: cls,
  } = $props();

  let root = $state();
  const radio = $derived(mode !== 'buttons');
  const look = $derived(variant === 'tiles' ? 'tiles' : 'bar');
  const fit = $derived(look === 'bar' && options.length > 0 && options.every((o) => !o.text));
  const same = (a, b) => a === b;
  const picked = $derived(options.findIndex((o) => same(o.value, value)));
  const usable = (o) => !o.disabled && !o.off;
  const stop = $derived(
    picked >= 0 && usable(options[picked]) ? picked : options.findIndex(usable),
  );
  const nameOf = (o) => o.label ?? o.text;

  export function buttonOf(v) {
    return root?.querySelectorAll('button')[options.findIndex((o) => same(o.value, v))];
  }

  function pick(o) {
    if (o.off || o.disabled) return;
    if (!radio) {
      (o.onclick ?? (() => onchange?.(o.value)))();
      return;
    }
    onfocus?.();
    onchange?.(o.value);
  }

  function keydown(e) {
    if (!radio || e.altKey || e.ctrlKey || e.metaKey) return;
    const KEYS = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
    const live = options.map((o, i) => (usable(o) ? i : -1)).filter((i) => i >= 0);
    if (!live.length) return;
    const at = e.target.closest('button');
    const from = [...root.querySelectorAll('button')].indexOf(at);
    let to;
    if (e.key === 'Home') to = live[0];
    else if (e.key === 'End') to = live[live.length - 1];
    else if (e.key in KEYS) {
      const k = live.indexOf(from);
      const after = live.findIndex((i) => i > from);
      const next =
        k >= 0
          ? k + KEYS[e.key]
          : KEYS[e.key] > 0
            ? Math.max(after, 0)
            : live.findLastIndex((i) => i < from);
      to = live[(next + live.length) % live.length];
    } else return;
    e.preventDefault();
    root.querySelectorAll('button')[to]?.focus();
    pick(options[to]);
  }
</script>

<div
  bind:this={root}
  class={[
    'segmented-control',
    `segmented-control--${look}`,
    fit && 'segmented-control--fit',
    disabled && 'is-disabled',
    cls,
  ]}
  inert={disabled}
  role={radio ? 'radiogroup' : 'group'}
  aria-label={label}
  aria-labelledby={labelledby}
  aria-describedby={describedBy}
  {title}
  onkeydown={keydown}
>
  {#each options as o, i (o.value)}
    {@const on = radio && i === picked}
    <button
      type="button"
      role={radio ? 'radio' : undefined}
      aria-checked={radio ? on : undefined}
      aria-label={o.text ? o.label : nameOf(o)}
      aria-describedby={radio ? describedBy : undefined}
      aria-disabled={o.off || undefined}
      tabindex={radio ? (i === stop ? 0 : -1) : undefined}
      disabled={o.disabled || disabled}
      title={o.title ?? (o.text ? undefined : nameOf(o))}
      class={['segmented-control__btn', on && 'is-selected', o.off && 'is-off', o.class]}
      style={o.style}
      onclick={() => pick(o)}
    >
      {#if look === 'tiles'}
        <span class="segmented-control__pic" aria-hidden="true">
          {#if content}{@render content(o)}
          {:else if o.drawn}<SectionIcon name={o.drawn} />
          {:else if o.icon}<i class={['fa-solid', `fa-${o.icon}`]} aria-hidden="true"></i>{/if}
        </span>
        {#if o.text}<span class="segmented-control__caption">{o.text}</span>{/if}
      {:else if content}{@render content(o)}
      {:else}
        {#if o.drawn}<SectionIcon name={o.drawn} />
        {:else if o.icon}<i class={['fa-solid', `fa-${o.icon}`]} aria-hidden="true"></i>{/if}
        {#if o.swatch}<span
            class="segmented-control__swatch"
            style:background={o.swatch}
            aria-hidden="true"
          ></span>{/if}
        {#if o.text}{o.text}{/if}
      {/if}
    </button>
  {/each}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .segmented-control--bar {
    display: flex;
    width: 100%;
    border-radius: var(--radius-md);
    background: var(--field-bg);
    overflow: hidden;
  }

  .segmented-control--bar.segmented-control--fit {
    width: max-content;
    justify-self: start;
  }

  .segmented-control--bar .segmented-control__btn {
    display: flex;
    flex: 1;
    align-items: center;
    justify-content: center;
    gap: var(--space-1);
    min-width: 0;
    height: var(--size-control);
    border: 0;
    background: none;
    cursor: pointer;
    padding: 0 var(--space-2);
    border-radius: 0;
    @include muted;
    color: var(--seg-color, var(--c-text-quiet));
    letter-spacing: var(--ls-06);
    text-transform: uppercase;
    @include ellipsis;
    transition:
      background var(--dur-base),
      color var(--dur-base);
    line-height: var(--lh-16);
  }

  .segmented-control--bar.segmented-control--fit .segmented-control__btn {
    flex: none;
    width: var(--size-control);
    padding: 0;
  }

  .segmented-control--bar .segmented-control__btn :global(svg),
  .segmented-control--bar .segmented-control__btn i {
    flex: none;
  }

  .segmented-control--bar .segmented-control__btn:not(.is-selected):hover {
    background: var(--field-hover);
    color: var(--c-text-strong);
  }

  .segmented-control--bar .segmented-control__btn.is-selected {
    background: var(--seg-active-bg, var(--selected-bg));
    color: var(--seg-active-color, var(--selected-fg));
  }

  .segmented-control--bar.is-disabled {
    --seg-color: var(--c-text-faint);
    --seg-active-bg: var(--field-hover);
    --seg-active-color: var(--c-text-dim);
  }

  .segmented-control--bar.is-disabled .segmented-control__btn {
    cursor: default;
  }

  .segmented-control--bar .segmented-control__btn.is-off {
    opacity: var(--o-disabled);
    cursor: not-allowed;
  }

  .segmented-control--bar .segmented-control__btn:focus-visible {
    @include focus-ring;
  }

  .segmented-control--tiles {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--space-2);
    width: 100%;
    background: none;
    overflow: visible;
    border-radius: 0;
  }

  .segmented-control--tiles:has(> :nth-child(2):last-child) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .segmented-control--tiles:has(> :only-child) {
    grid-template-columns: minmax(0, 1fr);
  }

  .segmented-control--tiles .segmented-control__btn {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-2);
    min-width: 0;
    border: 0;
    border-radius: var(--radius-md);
    background: var(--field-bg);
    cursor: pointer;
    padding: var(--space-2);
    color: var(--c-text-quiet);
    text-transform: none;
    letter-spacing: 0;
    transition:
      background var(--dur-base),
      color var(--dur-base),
      box-shadow var(--dur-base);
  }

  .segmented-control--tiles .segmented-control__pic {
    display: flex;
    align-items: center;
    justify-content: center;
    aspect-ratio: 4 / 3;
    min-height: 0;
  }

  .segmented-control--tiles .segmented-control__pic :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }

  .segmented-control--tiles .segmented-control__caption {
    text-align: center;
    font-size: var(--fs-sm);
    line-height: var(--lh-16);
  }

  .segmented-control--tiles .segmented-control__btn:not(.is-selected):hover {
    background: var(--field-hover);
    color: var(--c-text-strong);
  }

  .segmented-control--tiles .segmented-control__btn.is-selected {
    background: var(--field-bg);
    box-shadow: inset 0 0 0 2px var(--c-text);
    color: var(--c-text);
  }

  .segmented-control--tiles.is-disabled .segmented-control__btn,
  .segmented-control--tiles.is-disabled .segmented-control__btn.is-selected {
    background: var(--field-bg-dim);
    color: var(--c-text-faint);
    cursor: default;
  }

  .segmented-control--tiles.is-disabled .segmented-control__btn.is-selected {
    box-shadow: inset 0 0 0 2px var(--c-text-quiet);
  }

  .segmented-control--tiles .segmented-control__btn.is-off {
    opacity: var(--o-disabled);
    cursor: not-allowed;
  }

  .segmented-control--tiles .segmented-control__btn:focus-visible {
    @include focus-ring;
  }

  .segmented-control__swatch {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: var(--radius-round);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, currentcolor 25%, transparent);
  }
</style>
