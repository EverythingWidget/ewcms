<script>
  import { tick } from 'svelte';
  import Button from './Button.svelte';
  import Field from './Field.svelte';
  import { listDrag, rowsOf } from './list-drag.svelte.js';

  let { label, items = [], addLabel = 'Add image', onmove, onremove, onadd, row } = $props();
  const uid = $props.id();

  let list = $state();
  const ld = listDrag({
    lists: () => [rowsOf(list, '[data-prow]')],
    shape: () => String(items.length),
    ondrop: (d) => onmove(d.j, d.over.to),
    scroller: () => list,
    grabbing: true,
    swallowClick: true,
  });
  const drag = $derived(ld.drag);
  const grab = (e, j) => ld.grab(e, { j });
  const dropAt = (j) => ld.dropAt(j);

  async function nudge(e, j) {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const to = j + (e.key === 'ArrowUp' ? -1 : 1);
    if (to < 0 || to >= items.length) return;
    onmove(j, to);
    await tick();
    list.querySelector(`[data-prow="${to}"] .image__thumb`)?.focus();
  }
</script>

<div class="pl" role="group" aria-labelledby="{uid}-label">
  <Field {label} labelId="{uid}-label">
    <div class="pl__list" bind:this={list}>
      {#each items as fields, i (i)}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class={['pl__row', drag?.j === i && drag.moving && 'is-lifted', dropAt(i)]}
          style:translate={drag?.j === i && drag.moving ? `0 ${drag.dy}px` : null}
          data-prow={i}
          onkeydown={(e) => nudge(e, i)}
        >
          {@render row(fields, i, { grab: (e) => grab(e, i), remove: () => onremove(i) })}
        </div>
      {/each}
    </div>
  </Field>
  <Button icon="plus" onclick={onadd}>{addLabel}</Button>
</div>

<style lang="scss">
  @use '../styles/mixins' as *;

  .pl {
    @include stack(var(--space-2));
    justify-items: start;

    > :global(.tf) {
      justify-self: stretch;
    }
  }

  .pl__list {
    @include stack(var(--gap-cards));
  }

  .pl__row {
    position: relative;
    @include stack(var(--gap-items));
    border-radius: var(--radius-md);

    &.is-lifted {
      z-index: 2;
      box-shadow:
        0 0 0 1px var(--c-accent),
        0 12px 28px -12px var(--c-scrim);
    }

    &.is-drop-before::before,
    &.is-drop-after::after {
      content: '';
      position: absolute;
      inset-inline: 0;
      border-top: 2px solid var(--c-accent);
    }

    &.is-drop-before::before {
      top: calc(var(--gap-cards) / -2);
    }

    &.is-drop-after::after {
      bottom: calc(var(--gap-cards) / -2);
    }

    @include row-actions(':global(.image > .btn)');
  }

  :global(html.is-grabbing),
  :global(html.is-grabbing *) {
    cursor: grabbing !important;
  }
</style>
