<script>
  let {
    options = [],
    value,
    onchange,
    onfocus,
    label,
    labelledby,
    title,
    mode = 'radio',
    variant = '',
    disabled = false,
    content,
    class: cls,
  } = $props();

  let root = $state();
  const radio = $derived(mode !== 'buttons');
  const iconic = $derived(variant === 'icon' || variant === 'hset');
  const same = (a, b) => a === b;
  const picked = $derived(options.findIndex((o) => same(o.value, value)));
  const usable = (o) => !o.disabled && !o.off;
  const stop = $derived(
    picked >= 0 && usable(options[picked]) ? picked : options.findIndex(usable),
  );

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
    variant === 'hset' ? 'segmented-control__hset' : 'segmented-control',
    variant && `segmented-control--${variant}`,
    disabled && 'is-disabled',
    cls,
  ]}
  inert={disabled}
  role={radio ? 'radiogroup' : 'group'}
  aria-label={label}
  aria-labelledby={labelledby}
  {title}
  onkeydown={keydown}
>
  {#each options as o, i (o.value)}
    {@const on = radio && i === picked}
    <button
      type="button"
      role={radio ? 'radio' : undefined}
      aria-checked={radio ? on : undefined}
      aria-label={o.label ?? (iconic ? o.text : undefined)}
      aria-disabled={o.off || undefined}
      tabindex={radio ? (i === stop ? 0 : -1) : undefined}
      disabled={o.disabled || disabled}
      title={o.title ?? (iconic ? o.text : undefined)}
      class={[
        variant === 'hset' ? 'segmented-control__hset-btn' : 'segmented-control__btn',
        on && 'is-selected',
        o.off && 'is-off',
        o.class,
      ]}
      style={o.style}
      onclick={() => pick(o)}
    >
      {#if content}{@render content(o)}
      {:else}
        {#if o.icon}<i
            class={['fa-solid', `fa-${o.icon}`, variant === 'compact' && 'segmented-control__ic']}
            aria-hidden="true"
          ></i>{/if}
        {#if o.swatch}<span
            class="segmented-control__swatch"
            style:background={o.swatch}
            aria-hidden="true"
          ></span>{/if}
        {#if !iconic}{o.text}{/if}
      {/if}
    </button>
  {/each}
</div>

<style lang="scss">
  @use '../../styles/mixins' as *;

  :global(.segmented-control) {
    display: flex;
    border-radius: var(--radius-md);
    background: var(--field-bg);
    overflow: hidden;
  }

  :global(.segmented-control__btn) {
    flex: 1;
    min-width: 0;
    border: 0;
    background: none;
    cursor: pointer;
    padding: var(--space-2);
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

  :global(.segmented-control__btn:not(.is-selected):hover) {
    background: var(--field-hover);
    color: var(--c-text-strong);
  }

  :global(.segmented-control__btn.is-selected) {
    background: var(--seg-active-bg, var(--selected-bg));
    color: var(--seg-active-color, var(--selected-fg));
  }

  :global(.segmented-control.is-disabled),
  :global(.is-seg-disabled) {
    --seg-color: var(--c-text-faint);
    --seg-active-bg: var(--field-hover);
    --seg-active-color: var(--c-text-dim);
  }

  :global(.segmented-control.is-disabled .segmented-control__btn) {
    cursor: default;
  }

  :global(.segmented-control--thumbs) {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-2);
    background: none;
    box-shadow: none;
    overflow: visible;
    border-radius: 0;
  }

  :global(.segmented-control--thumbs .segmented-control__btn) {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-2);
    border-radius: var(--radius-md);
    background: var(--field-bg);
    text-transform: none;
    letter-spacing: 0;
  }

  :global(.segmented-control--thumbs .segmented-control__btn.is-selected) {
    background: var(--field-bg);
    box-shadow: inset 0 0 0 2px var(--c-text);
    color: var(--c-text);
  }

  :global(.segmented-control--thumbs.is-disabled .segmented-control__btn),
  :global(.segmented-control--thumbs.is-disabled .segmented-control__btn.is-selected) {
    background: var(--field-bg-dim);
    color: var(--c-text-faint);
  }

  :global(.segmented-control--thumbs.is-disabled .segmented-control__btn.is-selected) {
    box-shadow: inset 0 0 0 2px var(--c-text-quiet);
  }

  :global(.segmented-control__btn.is-off) {
    opacity: var(--o-disabled);
    cursor: not-allowed;
  }

  :global(.segmented-control--icon .segmented-control__btn) {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: var(--size-control);
    height: var(--size-control);
    padding: 0;
    font-size: var(--fs-lg);
    line-height: 1;
  }

  :global(.segmented-control--stacked .segmented-control__btn) {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-1);
  }

  :global(.segmented-control--compact .segmented-control__btn) {
    display: flex;
    flex: 1 1 auto;
    gap: var(--space-1);
    align-items: center;
    justify-content: center;
    padding-inline: var(--space-1);
    font-size: var(--fs-xs);
    white-space: nowrap;
  }

  :global(.segmented-control__ic) {
    font-size: var(--fs-xs);
  }

  :global(.segmented-control__swatch) {
    display: inline-block;
    width: 8px;
    height: 8px;
    margin-inline-end: var(--space-1);
    border-radius: var(--radius-round);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, currentcolor 25%, transparent);
    vertical-align: -1px;
  }

  :global(.segmented-control__hset) {
    display: flex;
    flex: none;
    height: var(--size-control);
    border-radius: var(--radius-md);
    overflow: hidden;
    background: var(--field-bg);
    justify-self: start;
  }

  :global(.segmented-control__hset-btn) {
    display: grid;
    flex: 1;
    place-items: center;
    height: 100%;
    width: 40px;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: none;
    color: var(--c-text-quiet);
    cursor: pointer;
    transition:
      color var(--dur-fast),
      background var(--dur-fast);
  }

  :global(.segmented-control__hset-btn:hover) {
    color: var(--c-text-strong);
    background: var(--field-hover);
  }

  :global(.segmented-control__hset-btn.is-selected) {
    background: var(--selected-bg);
    color: var(--selected-fg);
  }

  :global(.segmented-control__hset-btn:focus-visible) {
    @include focus-ring;
  }
</style>
