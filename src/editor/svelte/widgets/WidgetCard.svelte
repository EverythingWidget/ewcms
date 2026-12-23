<script>
  import Button from '../controls/Button.svelte';
  import Card from '../controls/Card.svelte';
  import { nameOf } from '../fields/content-groups.js';
  import { grow } from '../../lib/grow.js';
  import { widgetType } from '../../../widgets/index.js';

  let {
    widget,
    onopen,
    onselect,
    open = false,
    blocked = false,
    hot = false,
    onhover,
    ongrab,
    lifted = false,
    dy = 0,
    drop = '',
    motion = null,
    body = undefined,
    after = undefined,
    note = undefined,
  } = $props();

  const label = $derived(widgetType(widget?.type)?.label || `Unknown type "${widget?.type}"`);
  const name = $derived(nameOf(widget));
  const on = $derived(widget?.config?.enabled !== false);
</script>

<li
  class={['widget-card__item', lifted && 'is-lifted', drop]}
  style:translate={lifted ? `0 ${dy}px` : null}
  data-widget-item
>
  <Card
    as="div"
    off={!on}
    class={[
      'widget-card',
      open && 'is-open',
      blocked && 'is-blocked',
      hot && 'is-hot',
      lifted && 'is-lifted',
    ]}
    data-widget-card={widget?.id}
    onpointerenter={() => onhover?.(true)}
    onpointerleave={() => onhover?.(false)}
  >
    <span
      class="widget-card__grip"
      title="Drag to change reading order"
      aria-hidden="true"
      onpointerdown={ongrab}><i class="fa-solid fa-grip-vertical"></i></span
    >
    {#if motion?.elements}
      <button
        type="button"
        class="widget-card__toggle"
        aria-expanded={motion.expanded}
        aria-label="Animated elements of {label}"
        title={motion.expanded ? 'Hide its animated elements' : 'Show its animated elements'}
        onclick={motion.ontoggle}
        ><i
          class={['fa-solid fa-chevron-right widget-card__caret', motion.expanded && 'is-open']}
          aria-hidden="true"
        ></i></button
      >
    {/if}
    <button
      type="button"
      class="widget-card__open"
      title="Double-click to open {label}"
      aria-haspopup="dialog"
      aria-expanded={open}
      onclick={(e) => !blocked && onselect?.(e)}
      ondblclick={(e) => {
        e.stopPropagation();
        if (blocked || e.ctrlKey || e.metaKey || e.shiftKey) return;
        onopen();
      }}
      onkeydown={(e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        onopen();
      }}
    >
      <span>{label}</span>
      {#if name}<span class="widget-card__name">{name}</span>{/if}
    </button>
    {#if motion}
      <span class="widget-card__anim">{motion.animation || 'none'}</span>
      <Button
        variant="ghost"
        icon="play"
        class="widget-card__play"
        aria-label="Replay"
        disabled={!motion.animation}
        onclick={motion.onreplay}
      />
    {/if}
    {#if note}<span class="widget-card__note"
        ><i class="fa-solid fa-up-down" aria-hidden="true"></i>Shown above the {note} on the page</span
      >{/if}
    {#if body}
      <div class="widget-card__body" transition:grow>{@render body()}</div>
    {/if}
  </Card>
</li>
{#if after}
  <li class="widget-card__after" transition:grow>{@render after()}</li>
{/if}

<style lang="scss">
  @use '../../styles/mixins' as *;

  .widget-card__item {
    position: relative;
    @include drop-line(var(--space-2));

    &.is-lifted {
      z-index: 2;
    }
  }

  :global {
    .widget-card.widget-card {
      flex-flow: row wrap;
      align-items: center;
      gap: 0;
      column-gap: var(--space-1);
      min-width: 0;
      padding: 0;
      border: 0;
      border-color: transparent;
      border-radius: var(--radius-md);
      @include surface(var(--c-widget-card), $quiet: 45%);
      background: var(--c-widget-card);
      @include item-actions('.widget-card__play');

      &:hover,
      &.is-hot {
        box-shadow: inset 0 0 0 1px var(--c-widget-line-hover);
      }

      &.is-open {
        box-shadow: inset 0 0 0 2px var(--c-widget-accent);
      }

      &.is-blocked {
        opacity: var(--o-disabled);
        cursor: not-allowed;

        * {
          cursor: not-allowed;
        }
      }

      &.is-lifted {
        box-shadow:
          inset 0 0 0 1px var(--c-widget-line-hover),
          0 12px 28px -12px var(--c-scrim);
      }
    }
  }

  .widget-card__body,
  .widget-card__after {
    display: flow-root;
    flex: 1 0 100%;
    min-width: 0;
  }

  .widget-card__after {
    margin-top: calc(-1 * var(--space-2));
  }

  .widget-card__open {
    display: grid;
    flex: 1;
    min-width: 0;
    min-height: var(--size-row);
    padding: var(--space-1) var(--space-2) var(--space-1) 0;
    border: 0;
    border-radius: var(--radius-md);
    background: none;
    color: var(--c-text);
    font: inherit;
    font-size: var(--fs-base);
    line-height: var(--lh-20);
    text-align: left;
    align-content: center;
    cursor: pointer;

    span {
      @include ellipsis;
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  :global(.card.widget-card.is-off) .widget-card__open {
    color: var(--c-text-faint);
  }

  .widget-card__grip {
    display: grid;
    flex: none;
    place-items: center;
    align-self: stretch;
    width: 24px;
    margin-left: var(--space-1);
    color: var(--c-text-faint);
    font-size: var(--fs-sm);
    cursor: grab;
    touch-action: none;

    &:hover {
      color: var(--c-text);
    }
  }

  :global(.card.widget-card.is-lifted) .widget-card__grip {
    cursor: grabbing;
  }

  .widget-card__toggle {
    display: grid;
    place-items: center;
    flex: none;
    align-self: stretch;
    width: 16px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--c-text-faint);
    font-size: var(--fs-xs);
    cursor: pointer;

    &:hover {
      color: var(--c-text);
    }

    &:focus-visible {
      @include focus-ring;
    }
  }

  .widget-card__caret {
    transition: rotate var(--dur-fast);

    &.is-open {
      rotate: 90deg;
    }

    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }

  .widget-card__anim {
    flex: none;
    @include muted;
    letter-spacing: 0;
    text-transform: none;
  }

  :global(.widget-card__play) {
    flex: none;
    margin-right: var(--space-2);
  }

  .widget-card__note {
    display: flex;
    flex: 1 0 100%;
    align-items: center;
    gap: var(--space-2);
    // stylelint-disable-next-line local/grid-4px
    margin: calc(-1 * var(--space-1)) var(--space-2) calc(var(--space-2) - 1px) 30px;
    color: var(--c-text-quiet);
    font-size: var(--fs-sm);
    line-height: var(--lh-18);
  }

  .widget-card__name {
    color: var(--c-widget-accent);
  }

  :global(.card.widget-card.is-off) .widget-card__name {
    color: var(--c-text-faint);
  }
</style>
