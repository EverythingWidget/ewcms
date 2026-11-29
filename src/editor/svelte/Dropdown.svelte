<!--
  The editor's one option list: a Popover (no tip, 4px gap, width="fit") with role=listbox,
  arrow / Home / End keys, a #3CF tick on the right edge of every row, and the selected
  tint (--c-dropdown-on). Select and the widget toolbar's Style list use it.

    open, anchor, onclose, ignore   the Popover's
    options   a flat list ({ value, label, hint?, path?, note?, disabled? })
    groups    optional [{ group, options, rule? }] — Select's groups; takes the place of options
    pinned    options that stay at the top (Select's pinned groups, above the search field)
    value     the current choice (the tick and the selected tint)
    active    the highlighted row (bindable); the trigger owns type-ahead and opening
    align     'start' (default) or 'end' (a compact Select)
    label, listId   the listbox; listId also prefixes each option's id (aria-activedescendant)
    onpick(value, option)
    option    snippet (o, selected) for custom row content (typography, a two-line search hit)
    header    snippet above the scrolling options (Select's search field)
    style, class    passed onto the list (the Style list's site fonts)
-->
<script>
  import { tick } from 'svelte';
  import Popover from './Popover.svelte';
  import { firstOption, lastOption, nextOption } from '../lib/dropdown-nav.js';

  const uid = $props.id();
  let {
    open = false,
    anchor,
    options = [],
    groups = undefined,
    pinned = [],
    value = '',
    active = $bindable(-1),
    align = 'start',
    label = '',
    listId = uid,
    onpick,
    onclose,
    ignore = [],
    option,
    header,
    empty,
    two,
    mono = false,
    style = '',
    class: cls = '',
  } = $props();

  const rest = $derived(groups ? groups.flatMap((g) => g.options) : options);
  const all = $derived([...pinned, ...rest]);
  const split = $derived(!!(header || pinned.length));
  const optionId = (i) => `${listId}-${i}`;
  const atOf = (o) => all.indexOf(o);

  function reveal(i) {
    tick().then(() => document.getElementById(optionId(i))?.scrollIntoView({ block: 'nearest' }));
  }

  function move(dir) {
    const i = nextOption(all, active, dir);
    if (i >= 0) {
      active = i;
      reveal(i);
    }
  }

  function go(which) {
    const i = which === 'first' ? firstOption(all) : lastOption(all);
    if (i >= 0) {
      active = i;
      reveal(i);
    }
  }

  function pick(o) {
    if (!o || o.disabled) return;
    onpick?.(o.value, o);
  }

  function pickActive() {
    if (active >= 0) pick(all[active]);
  }

  function onkey(e) {
    if (!open) return;
    const inField = e.target?.closest?.('input, textarea');
    const key = e.key;
    if (inField) {
      if (key === 'ArrowDown') {
        e.preventDefault();
        move(1);
      } else if (key === 'ArrowUp') {
        e.preventDefault();
        move(-1);
      } else if (key === 'Enter') {
        e.preventDefault();
        pickActive();
      } else if (key === 'Tab') {
        onclose?.();
      }
      return;
    }
    if (key === 'ArrowDown') {
      e.preventDefault();
      move(1);
    } else if (key === 'ArrowUp') {
      e.preventDefault();
      move(-1);
    } else if (key === 'Home') {
      e.preventDefault();
      go('first');
    } else if (key === 'End') {
      e.preventDefault();
      go('last');
    } else if (key === 'Enter' || key === ' ') {
      e.preventDefault();
      pickActive();
    } else if (key === 'Tab') {
      onclose?.();
    }
  }

  $effect(() => {
    if (open && active >= 0) reveal(active);
  });

  function holdFocus(e) {
    if (!e.target.closest?.('input, textarea')) e.preventDefault();
  }

  function onhover(e) {
    const el = e.target.closest?.('[role="option"]');
    if (!el || el.getAttribute('aria-disabled') === 'true') return;
    const i = all.findIndex((_, k) => optionId(k) === el.id);
    if (i >= 0) active = i;
  }
</script>

<svelte:window onkeydown={onkey} />

{#if open && anchor}
  <Popover
    {open}
    {anchor}
    tip={false}
    width="fit"
    {align}
    role="presentation"
    {onclose}
    {ignore}
    class={['dd-pov', cls, split && 'is-split']}
  >
    <div
      class="dd"
      class:is-split={split}
      class:is-mono={mono}
      {style}
      onpointermove={onhover}
      role="listbox"
      tabindex="-1"
      id={listId}
      aria-label={label || undefined}
      aria-activedescendant={active >= 0 ? optionId(active) : undefined}
      onpointerdown={holdFocus}
    >
      {#if pinned.length}
        <div class="dd__pin">
          {#each pinned as o, i (o.value)}
            {@render row(o, i)}
          {/each}
        </div>
      {/if}
      {#if header}
        <div class="dd__head">{@render header()}</div>
      {/if}
      <div class="dd__scroll">
        {#if groups}
          {#each groups as g, gi (g.group ?? gi)}
            {#if g.rule && gi > 0}<div class="dd__rule" role="separator"></div>{/if}
            {#if g.group}<div class="dd__grp">{g.group}</div>{/if}
            {#each g.options as o (o.value)}
              {@render row(o, atOf(o))}
            {/each}
          {/each}
        {:else}
          {#each options as o, i (o.value)}
            {@render row(o, pinned.length + i)}
          {/each}
        {/if}
        {#if empty}{@render empty()}{/if}
      </div>
    </div>
  </Popover>
{/if}

{#snippet row(o, i)}
  {@const on = o.value === value}
  <!-- svelte-ignore a11y_interactive_supports_focus, a11y_click_events_have_key_events -->
  <div
    id={optionId(i)}
    class={['dd__opt', on && 'is-on', i === active && 'is-active', o.disabled && 'is-off', (o.path || two?.(o)) && 'is-two']}
    role="option"
    aria-selected={on}
    aria-disabled={o.disabled || undefined}
    onpointerdown={holdFocus}
    onclick={() => pick(o)}
  >
    <span class="dd__lab">
      {#if option}{@render option(o, on)}{:else}<span class="dd__text">{o.label}</span
        >{#if o.hint}<span class="dd__hint">{o.hint}</span>{/if}{/if}
    </span>
    <i class={['fa-solid fa-check dd__check', !on && 'is-off']} aria-hidden="true"></i>
  </div>
{/snippet}

<style lang="scss">
  :global(.pov.dd-pov.is-split .pov__body) {
    overflow: hidden;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .dd {
    min-width: 0;

    &.is-mono {
      font-family: var(--f-mono);
      font-size: var(--fs-base);
      font-weight: 400;
      line-height: 16px;
    }

    &.is-split {
      display: flex;
      flex-direction: column;
      min-height: 0;
      max-height: 100%;
    }
  }

  .dd__pin,
  .dd__head {
    flex: none;
  }

  .dd__scroll {
    .is-split > & {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
    }
  }

  .dd__grp {
    display: block;
    padding: var(--space-1) var(--space-2);
    color: var(--c-text-muted);
    font-size: var(--fs-xs);
  }

  .dd__rule {
    margin: var(--space-1) 0;
    border: 0;
    border-top: 1px solid var(--c-line);
  }

  .dd__opt {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    min-height: var(--size-control);
    padding: 0 var(--space-2);
    border-radius: var(--radius-sm);
    color: var(--c-text);
    font-size: var(--fs-base);
    cursor: pointer;

    &.is-on {
      background: var(--c-dropdown-on);
    }

    &.is-active {
      box-shadow: inset 0 0 0 1px var(--c-accent);
    }

    &.is-off {
      color: var(--c-text-faint);
      cursor: default;
    }

    &:hover:not(.is-off) {
      background: var(--c-control-hover);
    }

    &.is-on:hover:not(.is-off) {
      background: var(--c-dropdown-on);
    }

    &.is-two {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 12px;
      align-items: center;
      column-gap: var(--space-2);
      padding-block: var(--space-1);

      .dd__lab {
        flex-direction: column;
        align-items: stretch;
        gap: 0;
      }

      .dd__check {
        grid-column: 2;
        grid-row: 1 / span 2;
      }
    }
  }

  .dd__lab {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
    overflow: hidden;
  }

  .dd__text,
  .dd__lab > :not(.dd__hint) {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dd__hint {
    flex: none;
    margin-left: auto;
    color: var(--c-text-muted);
    font-size: var(--fs-xs);
  }

  // reserved 12px slot on the right edge of every row, hidden when not selected so labels line up
  .dd__check {
    flex: none;
    width: 12px;
    color: var(--c-accent);
    font-size: var(--fs-xs);
    text-align: center;

    &.is-off {
      visibility: hidden;
    }
  }
</style>
