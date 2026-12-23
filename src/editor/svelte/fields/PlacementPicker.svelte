<script>
  import Popover from '../controls/Popover.svelte';

  let {
    options,
    value,
    unset,
    axes = 'both',
    label = 'Placement',
    id,
    onchange,
    onfocus,
    disabled = false,
    describedBy,
  } = $props();

  let open = $state(false);
  let btn = $state();
  const cols = $derived(axes === 'v' ? 1 : 3);
  const rows = $derived(axes === 'h' ? 1 : 3);
  const current = $derived(value || unset);
  const at = $derived(
    Math.max(
      0,
      options.findIndex(([v]) => v === current),
    ),
  );
  const name = $derived(options[at]?.[1] ?? '');

  function pick(v) {
    open = false;
    btn?.focus();
    if (v === current) return;
    onfocus?.();
    onchange?.(v);
  }
</script>

{#snippet bars(i, size)}
  {@const at = [3, 5, 7][i] ?? 5}
  <svg class="placement-picker__bars" width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
    <rect x="0.5" y="0.5" width="15" height="15" rx="2" fill="none" stroke="currentColor" />
    {#if axes === 'h'}
      <rect x={at} y="4" width="2" height="8" rx="1" fill="currentColor" />
      <rect x={at + 4} y="4" width="2" height="8" rx="1" fill="currentColor" />
    {:else}
      <rect x="4" y={at} width="8" height="2" rx="1" fill="currentColor" />
      <rect x="4" y={at + 4} width="8" height="2" rx="1" fill="currentColor" />
    {/if}
  </svg>
{/snippet}

<button
  bind:this={btn}
  {id}
  type="button"
  class={['placement-picker', open && 'is-open']}
  aria-haspopup="dialog"
  aria-expanded={open}
  aria-describedby={describedBy}
  {disabled}
  aria-label="{label}: {name}"
  onclick={() => (open = !open)}
>
  {#if axes === 'both'}
    <span class="placement-picker__icon" style:--cols={cols} aria-hidden="true">
      {#each options as [v], i (v)}<i class={['placement-picker__px', i === at && 'is-on']}></i>{/each}
    </span>
  {:else}
    {@render bars(at, 12)}
  {/if}
  <span class="placement-picker__name">{name}</span>
  <i class="fa-solid fa-chevron-down placement-picker__caret" aria-hidden="true"></i>
</button>

<Popover {open} anchor={btn} {label} onclose={() => (open = false)}>
  <span class="popover__head">{label}</span>
  <div
    class="placement-picker__grid"
    style:--cols={cols}
    style:--rows={rows}
    role="radiogroup"
    aria-label={label}
  >
    {#each options as [v, text] (v)}
      {@const on = current === v}
      <button
        type="button"
        role="radio"
        aria-checked={on}
        aria-label={text}
        title={text}
        class={['placement-picker__cell', on && 'is-selected']}
        onclick={() => pick(v)}
        >{#if axes === 'both'}<i class="placement-picker__dot"></i>{:else}{@render bars(
            options.findIndex(([o]) => o === v),
            16,
          )}{/if}</button
      >
    {/each}
  </div>
</Popover>

<style lang="scss">
  @use '../../styles/mixins' as *;

  .placement-picker {
    display: flex;
    gap: var(--space-2);
    align-items: center;
    width: 100%;
    height: var(--size-control);
    padding: 0 var(--space-3);
    border: 0;
    border-radius: var(--radius-md);
    background: var(--field-bg);
    color: var(--c-text);
    font: inherit;
    font-size: var(--fs-xs);
    letter-spacing: var(--ls-04);
    text-transform: uppercase;
    cursor: pointer;

    &:hover:not(:disabled) {
      background: var(--field-hover);
    }

    &:disabled {
      opacity: var(--o-disabled);
      cursor: default;
    }

    &:focus-visible {
      @include focus-ring;
    }

    &.is-open .placement-picker__caret {
      rotate: 180deg;
    }
  }

  .placement-picker__icon {
    display: grid;
    flex: none;
    grid-template-columns: repeat(var(--cols), 4px);
    gap: 1px;
  }

  .placement-picker__px {
    width: 4px;
    height: 4px;
    border-radius: 1px;
    background: color-mix(in srgb, var(--white) 38%, var(--field-bg));

    &.is-on {
      background: var(--c-text);
    }
  }

  .placement-picker__name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-align: left;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .placement-picker__caret {
    font-size: var(--fs-2xs);
    transition: rotate var(--dur-fast);
  }

  .placement-picker__grid {
    display: grid;
    grid-template-columns: repeat(var(--cols), var(--size-control));
    grid-auto-rows: var(--size-control);
    place-self: center;
    overflow: hidden;
    border-radius: var(--radius-md);
    background: var(--field-bg);
  }

  .placement-picker__cell {
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    background: none;
    color: var(--c-text-quiet);
    cursor: pointer;

    &:hover:not(.is-selected) {
      background: var(--field-tile);
      color: var(--c-text-strong);
    }

    &.is-selected {
      background: var(--selected-bg);
      color: var(--selected-fg);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .placement-picker__bars {
    display: block;
    flex: none;
  }

  .placement-picker__dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: currentcolor;
  }
</style>
