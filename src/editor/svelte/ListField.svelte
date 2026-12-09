<script>
  import { tick } from 'svelte';
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import { listDrag, rowsOf } from './list-drag.svelte.js';

  let {
    label,
    ariaLabel,
    items = [],
    name = (_, i) => `${label} ${i + 1}`,
    addLabel = 'Add',
    hideAdd = false,
    cards = false,
    onmove,
    onremove,
    onadd,
    item,
  } = $props();

  let list = $state();
  const ld = listDrag({
    lists: () => [rowsOf(list, '[data-lrow]')],
    shape: () => String(items.length),
    ondrop: (d) => onmove(d.j, d.over.to),
    scroller: () => list,
    grabbing: true,
  });
  const drag = $derived(ld.drag);
  const grab = (e, j) => ld.grab(e, { j });
  const dropAt = (j) => ld.dropAt(j);

  async function nudge(e, j) {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    e.stopPropagation();
    const to = j + (e.key === 'ArrowUp' ? -1 : 1);
    if (to < 0 || to >= items.length) return;
    onmove(j, to);
    await tick();
    list.querySelector(`:scope > [data-lrow="${to}"] .lf__grip`)?.focus();
  }
</script>

<div class={['lf', cards && 'lf--cards']} role="group" aria-label={ariaLabel || label || undefined}>
  <Field {label} bare={!label}>
    <div class="lf__list" bind:this={list}>
      {#each items as it, i (i)}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class={['lf__item', drag?.j === i && drag.moving && 'is-lifted', dropAt(i)]}
          style:translate={drag?.j === i && drag.moving ? `0 ${drag.dy}px` : null}
          data-lrow={i}
          onkeydown={(e) => nudge(e, i)}
        >
          <div class="lf__bar">
            <button
              type="button"
              class="lf__grip"
              aria-label="Move: {name(it, i)} (drag, or Alt+↑/↓)"
              title="Drag to move (or Alt+↑/↓)"
              onpointerdown={(e) => grab(e, i)}
              ><i class="fa-solid fa-grip-vertical" aria-hidden="true"></i></button
            >
            <span class="lf__name">{name(it, i)}</span>
            <Button
              variant="ghost"
              icon="xmark"
              aria-label="Remove: {name(it, i)}"
              onclick={() => onremove(i)}
            />
          </div>
          {@render item(it, i)}
        </div>
      {/each}
    </div>
  </Field>
  {#if !hideAdd}
    <Button icon="plus" onclick={onadd}>{addLabel}</Button>
  {/if}
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .lf {
    min-width: 0;
    @include stack(var(--space-2));
    justify-items: start;

    > :global(*) {
      justify-self: stretch;
    }

    > :global(.btn) {
      justify-self: start;
    }
  }

  .lf__list {
    @include stack(var(--gap-items));
  }

  .lf__item {
    position: relative;
    min-width: 0;
    @include stack(var(--gap-items));
    padding: var(--space-2);
    border-radius: var(--radius-xl);
    border: 1px solid var(--c-line-strong);
  }

  .lf--cards .lf__item {
    background: transparent;
    border-color: var(--c-line-hover);
  }

  .lf__item.is-lifted {
    z-index: 2;
    background: var(--c-card);
    box-shadow:
      0 0 0 1px var(--c-accent),
      0 12px 28px -12px var(--c-scrim);
  }

  .lf__item.is-drop-before::before,
  .lf__item.is-drop-after::after {
    content: '';
    position: absolute;
    inset-inline: 0;
    border-top: 2px solid var(--c-accent);
  }

  .lf__item.is-drop-before::before {
    top: calc(var(--gap-items) / -2);
  }

  .lf__item.is-drop-after::after {
    bottom: calc(var(--gap-items) / -2);
  }

  .lf__grip {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--c-text-faint);
    cursor: grab;
    touch-action: none;

    &:hover,
    &:focus-visible {
      color: var(--c-text);
      outline: none;
    }

    &:focus-visible {
      box-shadow: inset 0 0 0 1px var(--c-accent);
    }
  }

  .lf__item {
    @include row-actions('.lf__bar > :global(.btn)');
  }

  .lf__bar {
    @include row(var(--space-1));
    min-height: 24px;
  }

  .lf__name {
    flex: 1;
    min-width: 0;
    @include ellipsis;
    font-size: var(--fs-sm);
    color: var(--c-text-dim);
  }
</style>
