<script>
  import { tick } from 'svelte';
  import Button from '../controls/Button.svelte';
  import Field from './Field.svelte';
  import { listDrag, itemsOf } from '../controls/list-drag.svelte.js';

  let { label, items = [], addLabel = 'Add image', onmove, onremove, onadd, row } = $props();
  const uid = $props.id();

  let list = $state();
  const ld = listDrag({
    lists: () => [itemsOf(list, '[data-image-card]')],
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
    list.querySelector(`[data-image-card="${to}"] .field__image-thumb`)?.focus();
  }
</script>

<div class="image-list" role="group" aria-labelledby="{uid}-label">
  <Field {label} labelId="{uid}-label">
    <div class="image-list__list" bind:this={list}>
      {#each items as fields, i (i)}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class={['image-list__card', drag?.j === i && drag.moving && 'is-lifted', dropAt(i)]}
          style:translate={drag?.j === i && drag.moving ? `0 ${drag.dy}px` : null}
          data-image-card={i}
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
  @use '../../styles/mixins' as *;

  .image-list {
    @include stack(var(--space-2));
    justify-items: start;

    > :global(.field) {
      justify-self: stretch;
    }
  }

  .image-list__list {
    @include stack(var(--space-5));
  }

  .image-list__card {
    position: relative;
    @include stack(var(--space-3));
    border-radius: var(--radius-md);

    &.is-lifted {
      z-index: 2;
      box-shadow:
        0 0 0 1px var(--c-accent),
        0 12px 28px -12px var(--c-scrim);
    }

    @include drop-line(var(--space-5));

    @include item-actions(':global(.field__image > .button)');
  }

  :global(html.is-grabbing),
  :global(html.is-grabbing *) {
    cursor: grabbing !important;
  }
</style>
