<script>
  import { tick } from 'svelte';
  import Popover from './Popover.svelte';
  import OptionListItem from './OptionListItem.svelte';
  import { firstOption, lastOption, nextOption } from './dropdown-nav.js';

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
    class={['dropdown__pov', cls, split && 'is-split']}
  >
    <div
      class="dropdown"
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
        <div class="dropdown__pin">
          {#each pinned as o, i (o.value)}
            {@render listItem(o, i)}
          {/each}
        </div>
      {/if}
      {#if header}
        <div class="dropdown__head">{@render header()}</div>
      {/if}
      <div class="dropdown__scroll">
        {#if groups}
          {#each groups as g, gi (gi)}
            {#if g.rule && gi > 0}<div class="dropdown__rule" role="separator"></div>{/if}
            {#if g.group}<div class="dropdown__grp">{g.group}</div>{/if}
            {#each g.options as o (o.value)}
              {@render listItem(o, atOf(o))}
            {/each}
          {/each}
        {:else}
          {#each options as o, i (o.value)}
            {@render listItem(o, pinned.length + i)}
          {/each}
        {/if}
        {#if empty}{@render empty()}{/if}
      </div>
    </div>
  </Popover>
{/if}

{#snippet listItem(o, i)}
  <OptionListItem
    id={optionId(i)}
    item={o}
    on={o.value === value}
    active={i === active}
    two={!!(o.path || two?.(o))}
    {option}
    onpick={() => pick(o)}
    onpointerdown={holdFocus}
  />
{/snippet}

<style lang="scss">
  :global(.popover.dropdown__pov.is-split .popover__body) {
    overflow: hidden;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .dropdown {
    min-width: 0;

    &.is-mono {
      font-family: var(--f-mono);
      font-size: var(--fs-base);
      font-weight: var(--fw-regular);
      line-height: var(--lh-16);
    }

    &.is-split {
      display: flex;
      flex-direction: column;
      min-height: 0;
      max-height: 100%;
    }
  }

  .dropdown__pin,
  .dropdown__head {
    flex: none;
  }

  .dropdown__scroll {
    .is-split > & {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
    }
  }

  .dropdown__grp {
    display: block;
    padding: var(--space-1) var(--space-2);
    color: var(--c-text-quiet);
    font-size: var(--fs-xs);
  }

  .dropdown__rule {
    margin: var(--space-1) 0;
    border: 0;
    border-top: 1px solid transparent;
  }
</style>
